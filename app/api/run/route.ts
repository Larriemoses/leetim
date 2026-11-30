import { NextResponse } from "next/server";
import { z } from "zod";
import { buildPrompt } from "@/lib/prompts";
import { routeCompletion } from "@/lib/router";
import { requireApiUser } from "@/lib/auth";
import { workloadTier, type ModelChoiceId, type WorkloadName } from "@/config/models";
import { detectWorkload } from "@/lib/workload";
import { formatResearchContext, needsWebResearch, researchWeb } from "@/lib/research";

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
});

type RunBody = z.infer<typeof requestSchema>;

async function executeRun(body: RunBody, report: (message: string) => void = () => {}) {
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
  if (body.attachments.length) report(`Reading ${body.attachments.length} saved reference${body.attachments.length === 1 ? "" : "s"}`);
  const attachedContext = body.attachments.length ? `PRIVATE DOCUMENT EXCERPTS\n${body.attachments.map((item) => `DOCUMENT: ${item.title}\n${item.excerpt}`).join("\n\n---\n\n")}` : undefined;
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
    if (!request.headers.get("accept")?.includes("application/x-ndjson")) return NextResponse.json(await executeRun(body));
    const encoder = new TextEncoder();
    const stream = new ReadableStream({ start(controller) {
      const send = (event: object) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      void executeRun(body, (message) => send({ type: "status", message }))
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
