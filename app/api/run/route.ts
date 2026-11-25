import { NextResponse } from "next/server";
import { z } from "zod";
import { buildPrompt } from "@/lib/prompts";
import { routeCompletion } from "@/lib/router";
import { isTaskName, taskConfig } from "@/lib/tasks";

const requestSchema = z.object({
  task: z.string(),
  request: z.string().min(3).max(50_000),
  brandKit: z.string().max(20_000).optional(),
  template: z.string().max(20_000).optional(),
});

export async function POST(request: Request) {
  try {
    const body = requestSchema.parse(await request.json());
    if (!isTaskName(body.task)) return NextResponse.json({ error: "Unknown task type" }, { status: 400 });
    const task = taskConfig[body.task];
    const prompt = buildPrompt({ ...body, task: body.task });
    const result = await routeCompletion({ ...prompt, task: body.task, tier: task.tier, temperature: task.temperature });
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to run task";
    return NextResponse.json({ error: message }, { status: error instanceof z.ZodError ? 400 : 503 });
  }
}
