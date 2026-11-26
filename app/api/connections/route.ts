import { NextResponse } from "next/server";
import { modelEnv } from "@/config/models";
import { getSupabaseAdmin } from "@/lib/supabase";
import { requireApiUser } from "@/lib/auth";

type Connection = { id: string; label: string; configured: boolean; detail: string };

export async function GET(request: Request) {
  const auth = await requireApiUser(request);
  if ("response" in auth) return auth.response;
  const connections: Connection[] = [
    { id: "gemini", label: "Gemini", configured: Boolean(modelEnv.GEMINI_API_KEY), detail: modelEnv.GEMINI_API_KEY ? modelEnv.GEMINI_STANDARD_MODEL : "API key required" },
    { id: "groq", label: "Groq", configured: Boolean(modelEnv.GROQ_API_KEY), detail: modelEnv.GROQ_API_KEY ? modelEnv.GROQ_HEAVY_MODEL : "API key required" },
    { id: "openrouter", label: "OpenRouter", configured: Boolean(modelEnv.OPENROUTER_API_KEY), detail: modelEnv.OPENROUTER_API_KEY ? modelEnv.OPENROUTER_FREE_MODEL : "API key required" },
    { id: "supabase", label: "Supabase", configured: Boolean(getSupabaseAdmin()), detail: getSupabaseAdmin() ? "Library and activity sync ready" : "Project URL and secret key required" },
  ];

  return NextResponse.json({ connections });
}
