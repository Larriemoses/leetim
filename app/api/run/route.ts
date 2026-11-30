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

export async function POST(request: Request) {
  const auth = await requireApiUser(request);
  if ("response" in auth) return auth.response;
  try {
    const body = requestSchema.parse(await request.json());
    const workload = detectWorkload(body.request) as WorkloadName;
    const exactModel = body.modelChoice !== "auto";
    const temperature = workload === "technical" ? 0.2 : workload === "heavy" ? 0.4 : workload === "light" ? 0.3 : 0.5;
    const shouldResearch = body.webResearch && needsWebResearch(body.request);
    let research = null;
    if (shouldResearch) {
      try { research = await researchWeb(body.request); }
      catch { /* A research outage must not prevent an otherwise useful answer. */ }
    }
    const attachedContext = body.attachments.length
      ? `PRIVATE DOCUMENT EXCERPTS\n${body.attachments.map((item) => `DOCUMENT: ${item.title}\n${item.excerpt}`).join("\n\n---\n\n")}`
      : undefined;
    const prompt = buildPrompt({ ...body, workload, attachedContext, researchContext: research ? formatResearchContext(research) : undefined });
    const result = await routeCompletion({
      ...prompt,
      task: "general_chat",
      tier: workloadTier[workload],
      workload,
      modelChoice: body.modelChoice as ModelChoiceId,
      allowFallback: exactModel ? false : body.allowFallback,
      temperature,
    });
    return NextResponse.json({
      ...result,
      research: research ? { used: true, provider: research.provider, model: research.model, sources: research.sources } : { used: false, attempted: shouldResearch },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to complete the request";
    return NextResponse.json({ error: message }, { status: error instanceof z.ZodError ? 400 : 503 });
  }
}
