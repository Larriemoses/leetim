import { NextResponse } from "next/server";
import { modelEnv } from "@/config/models";
import { getSupabaseAdmin } from "@/lib/supabase";

type Connection = { id: string; label: string; configured: boolean; detail: string };

export async function GET() {
  const connections: Connection[] = [
    { id: "gemini", label: "Gemini", configured: Boolean(modelEnv.GEMINI_API_KEY), detail: modelEnv.GEMINI_API_KEY ? modelEnv.GEMINI_STANDARD_MODEL : "API key required" },
    { id: "groq", label: "Groq", configured: Boolean(modelEnv.GROQ_API_KEY), detail: modelEnv.GROQ_API_KEY ? modelEnv.GROQ_HEAVY_MODEL : "API key required" },
    { id: "openrouter", label: "OpenRouter", configured: Boolean(modelEnv.OPENROUTER_API_KEY), detail: modelEnv.OPENROUTER_API_KEY ? modelEnv.OPENROUTER_FREE_MODEL : "API key required" },
    { id: "supabase", label: "Supabase", configured: Boolean(getSupabaseAdmin()), detail: getSupabaseAdmin() ? "Library and activity sync ready" : "Project URL and service key required" },
  ];

  try {
    const baseUrl = modelEnv.OLLAMA_BASE_URL.replace(/\/v1\/?$/, "");
    const response = await fetch(`${baseUrl}/api/tags`, { signal: AbortSignal.timeout(1_500), cache: "no-store" });
    const payload = response.ok ? await response.json() as { models?: { name: string }[] } : {};
    const models = payload.models?.map((model) => model.name) ?? [];
    const chatReady = models.some((name) => name === modelEnv.OLLAMA_CHAT_MODEL || name.startsWith(`${modelEnv.OLLAMA_CHAT_MODEL}:`));
    connections.unshift({ id: "ollama", label: "Ollama", configured: chatReady, detail: chatReady ? `${modelEnv.OLLAMA_CHAT_MODEL} ready locally` : `Service online · install ${modelEnv.OLLAMA_CHAT_MODEL}` });
  } catch {
    connections.unshift({ id: "ollama", label: "Ollama", configured: false, detail: "Local service is offline" });
  }

  return NextResponse.json({ connections });
}
