import { NextResponse } from "next/server";
import { z } from "zod";
import { buildPrompt } from "@/lib/prompts";
import { routeCompletion } from "@/lib/router";
import { isTaskName, taskConfig } from "@/lib/tasks";
import { validateFlyerOutput } from "@/lib/output-validation";
import { requireApiUser } from "@/lib/auth";

const requestSchema = z.object({
  task: z.string(),
  request: z.string().min(3).max(50_000),
  brandKit: z.string().max(20_000).optional(),
  template: z.string().max(20_000).optional(),
});

export async function POST(request: Request) {
  const auth = await requireApiUser(request);
  if ("response" in auth) return auth.response;
  try {
    const body = requestSchema.parse(await request.json());
    if (!isTaskName(body.task)) return NextResponse.json({ error: "Unknown task type" }, { status: 400 });
    const task = taskConfig[body.task];
    const prompt = buildPrompt({ ...body, task: body.task });
    let result = await routeCompletion({ ...prompt, task: body.task, tier: task.tier, temperature: task.temperature });
    if (body.task !== "flyer_copy") return NextResponse.json(result);

    let validation = validateFlyerOutput(result.content, body.brandKit, body.template);
    if (!validation.valid) {
      const repairPrompt = `${prompt.user}\n\nYour previous output failed validation:\n- ${validation.errors.join("\n- ")}\n\nReturn corrected JSON only.`;
      result = await routeCompletion({ ...prompt, user: repairPrompt, task: body.task, tier: task.tier, temperature: 0.2 });
      validation = validateFlyerOutput(result.content, body.brandKit, body.template);
    }
    return NextResponse.json({
      ...result,
      content: validation.formattedContent,
      validation: { valid: validation.valid, errors: validation.errors, reviewRequired: !validation.valid },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to run task";
    return NextResponse.json({ error: message }, { status: error instanceof z.ZodError ? 400 : 503 });
  }
}
