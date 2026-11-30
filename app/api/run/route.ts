import { NextResponse } from "next/server";
import { z } from "zod";
import { buildPrompt } from "@/lib/prompts";
import { routeCompletion } from "@/lib/router";
import { requireApiUser } from "@/lib/auth";
import { workloadTier, type ModelChoiceId, type WorkloadName } from "@/config/models";
import { detectWorkload } from "@/lib/workload";
import { formatResearchContext, needsWebResearch, researchWeb } from "@/lib/research";
import { getSupabaseUserClient } from "@/lib/supabase";

const requestSchema = z.object({
  request: z.string().min(3).max(50_000),
  modelChoice: z.enum(["auto", "gemini", "gemini-light", "groq-heavy", "groq-light", "openrouter-free"]).default("auto"),
  allowFallback: z.boolean().default(true),
  brandKit: z.string().max(20_000).optional(),
  template: z.string().max(20_000).optional(),
  customInstructions: z.string().max(5_000).optional(),
  concise: z.boolean().default(false),
  webResearch: z.boolean().default(true),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(20_000) })).max(20).default([]),
  attachments: z.array(z.object({ title: z.string().min(1).max(255), excerpt: z.string().max(20_000) })).max(5).default([]),
  workspaceId: z.string().uuid().optional(),
});

type RunBody = z.infer<typeof requestSchema>;

async function resolveMentionedKnowledge(request: Request, body: RunBody) {
  if (!body.workspaceId || !body.request.includes("@")) return [];
  const client = getSupabaseUserClient(request); if (!client) return [];
  const [assets, documents] = await Promise.all([
    client.from("knowledge_assets").select("id,title,content").eq("workspace_id", body.workspaceId).eq("status", "approved"),
    client.from("knowledge_documents").select("id,title").eq("workspace_id", body.workspaceId).eq("status", "ready"),
  ]);
  const referencedAssets = (assets.data ?? []).filter((item) => body.request.toLowerCase().includes(`@${item.title.toLowerCase()}`)).map((item) => ({ title: item.title, excerpt: item.content }));
  const referencedDocuments = (documents.data ?? []).filter((item) => body.request.toLowerCase().includes(`@${item.title.toLowerCase()}`));
  if (!referencedDocuments.length) return referencedAssets;
  const sections = await client.from("knowledge_sections").select("document_id,content,section_index").in("document_id", referencedDocuments.map((item) => item.id)).order("section_index");
  return [...referencedAssets, ...referencedDocuments.map((document) => ({ title: document.title, excerpt: (sections.data ?? []).filter((section) => section.document_id === document.id).map((section) => section.content).join("\n\n").slice(0, 20_000) }))];
}

async function executeRun(request: Request, body: RunBody, report: (message: string) => void = () => {}) {
  report("Analysing your request");
  const workload = detectWorkload(body.request) as WorkloadName;
  const exactModel = body.modelChoice !== "auto";
  const temperature = workload === "technical" ? 0.2 : workload === "heavy" ? 0.4 : workload === "light" ? 0.3 : 0.5;
  const shouldResearch = body.webResearch && needsWebResearch(body.request);
  let research = null;
  if (shouldResearch) {
    report("Researching the live web");
    try { research = await researchWeb(body.request); } catch { /* Continue without research. */ }
    report(research ? `Checking ${research.sources.length} research sources` : "Web research unavailable · continuing carefully");
  }
  const mentioned = await resolveMentionedKnowledge(request, body);
  const references = [...body.attachments, ...mentioned.filter((item) => !body.attachments.some((attached) => attached.title === item.title))].slice(0, 8);
  if (references.length) report(`Reading ${references.length} saved reference${references.length === 1 ? "" : "s"}`);
  const attachedContext = references.length ? `PRIVATE DOCUMENT EXCERPTS\n${references.map((item) => `DOCUMENT: ${item.title}\n${item.excerpt}`).join("\n\n---\n\n")}` : undefined;
  const prompt = buildPrompt({ ...body, workload, attachedContext, researchContext: research ? formatResearchContext(research) : undefined });
  report("Generating the response");
  const result = await routeCompletion({ ...prompt, task: "general_chat", tier: workloadTier[workload], workload, modelChoice: body.modelChoice as ModelChoiceId, allowFallback: exactModel ? false : body.allowFallback, temperature, onStatus: report });
  report("Finalising the answer");
  return { ...result, research: research ? { used: true, provider: research.provider, model: research.model, sources: research.sources } : { used: false, attempted: shouldResearch } };
}

export async function POST(request: Request) {
  const auth = await requireApiUser(request);
  if ("response" in auth) return auth.response;
  try {
    const body = requestSchema.parse(await request.json());
    if (!request.headers.get("accept")?.includes("application/x-ndjson")) return NextResponse.json(await executeRun(request, body));
    const encoder = new TextEncoder();
    const stream = new ReadableStream({ start(controller) {
      const send = (event: object) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      void executeRun(request, body, (message) => send({ type: "status", message }))
        .then((result) => send({ type: "result", result }))
        .catch((error) => send({ type: "error", error: error instanceof Error ? error.message : "Unable to complete the request" }))
        .finally(() => controller.close());
    } });
    return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache, no-transform" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to complete the request";
    return NextResponse.json({ error: message }, { status: error instanceof z.ZodError ? 400 : 503 });
  }
}
