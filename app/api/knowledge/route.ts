import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { getSupabaseUserClient } from "@/lib/supabase";

const kind = z.enum(["note", "prompt", "skill", "link", "image"]);

export async function GET(request: Request) {
  const auth = await requireApiUser(request); if ("response" in auth) return auth.response;
  const client = getSupabaseUserClient(request); if (!client) return NextResponse.json({ error: "Knowledge storage is not configured" }, { status: 503 });
  const workspaceId = new URL(request.url).searchParams.get("workspaceId");
  if (!workspaceId) return NextResponse.json({ assets: [] });
  const { data, error } = await client.from("knowledge_assets").select("id,title,asset_type,content,status,updated_at").eq("workspace_id", workspaceId).order("updated_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 503 });
  return NextResponse.json({ assets: data });
}

export async function POST(request: Request) {
  const auth = await requireApiUser(request); if ("response" in auth) return auth.response;
  const client = getSupabaseUserClient(request); if (!client) return NextResponse.json({ error: "Knowledge storage is not configured" }, { status: 503 });
  try {
    const body = z.object({ workspaceId: z.string().uuid(), title: z.string().trim().min(1).max(160), assetType: kind, content: z.string().max(50_000), approved: z.boolean().default(false) }).parse(await request.json());
    const { data, error } = await client.from("knowledge_assets").insert({ workspace_id: body.workspaceId, created_by: auth.user.id, title: body.title, asset_type: body.assetType, content: body.content, status: body.approved ? "approved" : "draft" }).select("id,title,asset_type,content,status,updated_at").single();
    if (error) throw error; return NextResponse.json({ asset: data }, { status: 201 });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to save knowledge" }, { status: 400 }); }
}

export async function PATCH(request: Request) {
  const auth = await requireApiUser(request); if ("response" in auth) return auth.response;
  const client = getSupabaseUserClient(request); if (!client) return NextResponse.json({ error: "Knowledge storage is not configured" }, { status: 503 });
  try {
    const body = z.object({ id: z.string().uuid(), status: z.enum(["draft", "approved", "archived"]) }).parse(await request.json());
    const { data, error } = await client.from("knowledge_assets").update({ status: body.status, updated_at: new Date().toISOString() }).eq("id", body.id).select("id,title,asset_type,content,status,updated_at").single();
    if (error) throw error; return NextResponse.json({ asset: data });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update knowledge" }, { status: 400 }); }
}
