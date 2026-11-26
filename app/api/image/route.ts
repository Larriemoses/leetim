import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { resolveImageModel } from "@/config/image-models";
import { getPublicWebsiteContext } from "@/lib/public-web-context";
import { isDesignedGraphicRequest } from "@/lib/image-intent";
import { compositeGraphicText, extractExactHeadline, stripQuotedWording } from "@/lib/graphic-compositor";

export const runtime = "nodejs";

const requestSchema = z.object({
  prompt: z.string().trim().min(3).max(2_048),
  modelChoice: z.enum(["auto", "image-accurate", "image-fast", "image-draft", "image-design"]).default("auto"),
});

const responseSchema = z.object({
  success: z.boolean(),
  result: z.object({ image: z.string().min(1) }).optional(),
  errors: z.array(z.object({ message: z.string().optional() }).passthrough()).optional(),
});

export async function POST(request: Request) {
  const auth = await requireApiUser(request);
  if ("response" in auth) return auth.response;

  try {
    const { prompt, modelChoice } = requestSchema.parse(await request.json());
    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
    const token = process.env.CLOUDFLARE_AI_TOKEN;
    const target = resolveImageModel(modelChoice);
    const model = target.id;
    if (!accountId || !token) throw new Error("Cloudflare image generation is not configured.");

    const startedAt = Date.now();
    const designedGraphic = isDesignedGraphicRequest(prompt);
    const width = designedGraphic ? 768 : 1024;
    const height = designedGraphic ? 1024 : 768;
    const exactHeadline = designedGraphic ? extractExactHeadline(prompt) : "";
    const websiteContext = await getPublicWebsiteContext(prompt);
    const visualRequest = exactHeadline ? stripQuotedWording(prompt) : prompt;
    const typographyDirection = designedGraphic && exactHeadline
      ? "Create only the visual background and decorative artwork. Leave a clean, uncluttered area across the top quarter for a headline. Do not render any words, letters, numbers, captions, logos, watermarks, or imitation typography anywhere in the image."
      : "Render requested wording exactly as written.";
    const precisePrompt = `Follow this description precisely. Include every requested visual element, preserve the requested count, placement, colours, and style, and do not add unrelated subjects. ${typographyDirection}\n\n${visualRequest}${websiteContext ? `\n\nPublic website context (use this only for factual brand direction): ${websiteContext}` : ""}`;
    const form = new FormData();
    form.append("prompt", precisePrompt);
    form.append("width", String(width));
    form.append("height", String(height));
    form.append("guidance", "5");
    const jsonBody = model.includes("lucid-origin")
      ? { prompt: precisePrompt, guidance: 7, width, height, num_steps: 24 }
      : { prompt: precisePrompt, steps: 4 };
    const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`, {
      method: "POST",
      headers: target.transport === "multipart" ? { Authorization: `Bearer ${token}` } : { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: target.transport === "multipart" ? form : JSON.stringify(jsonBody),
      signal: AbortSignal.timeout(55_000),
    });
    const payload = responseSchema.safeParse(await response.json());
    if (!payload.success) throw new Error("Cloudflare returned an unexpected image response.");
    if (!response.ok || !payload.data.success || !payload.data.result?.image) {
      const providerMessage = payload.data.errors?.[0]?.message;
      if (response.status === 429) throw new Error("The free image allowance has been used for today. It resets at 00:00 UTC.");
      throw new Error(providerMessage || "Cloudflare could not generate that image.");
    }

    const finalImage = designedGraphic ? await compositeGraphicText(payload.data.result.image, prompt, width, height) : payload.data.result.image;
    return NextResponse.json({
      content: designedGraphic && exactHeadline ? "Here’s your design. I rendered the headline separately so the wording stays exact." : "Here’s the image I generated for you.",
      image: { dataUrl: `data:image/jpeg;base64,${finalImage}`, mimeType: "image/jpeg", alt: prompt },
      provider: "cloudflare",
      model,
      tier: "image",
      workload: "image",
      fallbackUsed: false,
      durationMs: Date.now() - startedAt,
      tokens: 0,
    });
  } catch (error) {
    const message = error instanceof Error && error.name === "TimeoutError"
      ? "Image generation timed out. Please try again."
      : error instanceof Error ? error.message : "Unable to generate the image.";
    return NextResponse.json({ error: message }, { status: error instanceof z.ZodError ? 400 : 503 });
  }
}
