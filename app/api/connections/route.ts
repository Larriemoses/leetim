import { NextResponse } from "next/server";
import { modelEnv } from "@/config/models";
import { getSupabaseAdmin } from "@/lib/supabase";
import { requireApiUser } from "@/lib/auth";

type Connection = { id: string; label: string; configured: boolean; detail: string; kind: "tool" | "model" | "data"; available: boolean };

export async function GET(request: Request) {
  const auth = await requireApiUser(request);
  if ("response" in auth) return auth.response;
  const connections: Connection[] = [
    { id: "gmail", label: "Gmail", configured: false, available: false, kind: "tool", detail: "Read threads and create drafts with approval" },
    { id: "google-drive", label: "Google Drive", configured: false, available: false, kind: "tool", detail: "Use files and folders as working context" },
    { id: "facebook", label: "Facebook & Instagram", configured: false, available: false, kind: "tool", detail: "Prepare and approve social publishing workflows" },
    { id: "mcp", label: "MCP tools", configured: false, available: false, kind: "tool", detail: "Connect additional services through tool servers" },
    { id: "gemini", label: "Gemini", configured: Boolean(modelEnv.GEMINI_API_KEY), available: true, kind: "model", detail: modelEnv.GEMINI_API_KEY ? modelEnv.GEMINI_STANDARD_MODEL : "API key required" },
    { id: "groq", label: "Groq", configured: Boolean(modelEnv.GROQ_API_KEY), available: true, kind: "model", detail: modelEnv.GROQ_API_KEY ? modelEnv.GROQ_HEAVY_MODEL : "API key required" },
    { id: "openrouter", label: "OpenRouter", configured: Boolean(modelEnv.OPENROUTER_API_KEY), available: true, kind: "model", detail: modelEnv.OPENROUTER_API_KEY ? modelEnv.OPENROUTER_FREE_MODEL : "API key required" },
    { id: "cloudflare", label: "Cloudflare Images", configured: Boolean(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_AI_TOKEN), available: true, kind: "model", detail: process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_AI_TOKEN ? "FLUX.2 Klein 9B, Klein 4B, Leonardo Lucid and FLUX.1 Schnell" : "Account ID and API token required" },
    { id: "supabase", label: "Supabase", configured: Boolean(getSupabaseAdmin()), available: true, kind: "data", detail: getSupabaseAdmin() ? "Library and activity sync ready" : "Project URL and secret key required" },
  ];

  return NextResponse.json({ connections });
}
