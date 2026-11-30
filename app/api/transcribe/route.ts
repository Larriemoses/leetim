import OpenAI from "openai";
import { NextResponse } from "next/server";
import { modelEnv, transcriptionModel } from "@/config/models";
import { requireApiUser } from "@/lib/auth";

export async function POST(request: Request) {
  const auth = await requireApiUser(request);
  if ("response" in auth) return auth.response;
  if (!modelEnv.GROQ_API_KEY) return NextResponse.json({ error: "Voice transcription is not configured" }, { status: 503 });
  try {
    const form = await request.formData();
    const audio = form.get("audio");
    if (!(audio instanceof File)) return NextResponse.json({ error: "No audio recording received" }, { status: 400 });
    if (audio.size > 20 * 1024 * 1024) return NextResponse.json({ error: "Recordings must be 20 MB or smaller" }, { status: 400 });
    const client = new OpenAI({ apiKey: modelEnv.GROQ_API_KEY, baseURL: "https://api.groq.com/openai/v1" });
    const result = await client.audio.transcriptions.create({ file: audio, model: transcriptionModel, response_format: "json" });
    return NextResponse.json({ text: result.text.trim() });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to transcribe recording" }, { status: 503 });
  }
}
