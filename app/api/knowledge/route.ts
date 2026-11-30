import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { getSupabaseUserClient } from "@/lib/supabase";

const kind = z.enum(["note", "prompt", "skill", "link", "image"]);
const fields = "id,title,asset_type,content,status,updated_at";

export async function GET(request: Request) {
  const auth = await requireApiUser(request); if ("response" in auth) return auth.response;
  const client = getSupabaseUserClient(request); if (!client) return NextResponse.json({ error: "Knowledge storage is not configured" }, { status: 503 });
  const workspaceId = new URL(request.url).searchParams.get("workspaceId");
  if (!workspaceId) return NextResponse.json({ assets: [] });
  const [{ data, error }, documents] = await Promise.all([
    client.from("knowledge_assets").select(fields).eq("workspace_id", workspaceId).neq("status", "archived").order("updated_at", { ascending: false }),
    client.from("knowledge_documents").select("id,title,status,updated_at").eq("workspace_id", workspaceId).neq("status", "failed").order("updated_at", { ascending: false }),
  ]);
  if (error) return NextResponse.json({ error: error.message }, { status: 503 });
  if (documents.error) return NextResponse.json({ error: documents.error.message }, { status: 503 });
  return NextResponse.json({ assets: [...(data ?? []), ...(documents.data ?? []).map((document) => ({ ...document, asset_type: "document", content: "", status: document.status === "ready" ? "approved" : "draft" }))] });
}

export async function POST(request: Request) {
  const auth = await requireApiUser(request); if ("response" in auth) return auth.response;
  const client = getSupabaseUserClient(request); if (!client) return NextResponse.json({ error: "Knowledge storage is not configured" }, { status: 503 });
  try {
    const body = z.object({ workspaceId: z.string().uuid(), title: z.string().trim().min(1).max(160), assetType: kind, content: z.string().max(50_000), approved: z.boolean().default(false) }).parse(await request.json());
    const [sameAsset, sameDocument] = await Promise.all([
      client.from("knowledge_assets").select("id").eq("workspace_id", body.workspaceId).ilike("title", body.title).maybeSingle(),
      client.from("knowledge_documents").select("id").eq("workspace_id", body.workspaceId).ilike("title", body.title).maybeSingle(),
    ]);
    if (sameAsset.data || sameDocument.data) return NextResponse.json({ error: "A knowledge item with this name already exists." }, { status: 409 });
    const { data, error } = await client.from("knowledge_assets").insert({ workspace_id: body.workspaceId, created_by: auth.user.id, title: body.title, asset_type: body.assetType, content: body.content, status: body.approved ? "approved" : "draft" }).select("id,title,asset_type,content,status,updated_at").single();
    if (error) throw error; return NextResponse.json({ asset: data }, { status: 201 });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to save knowledge" }, { status: 400 }); }
}

export async function PATCH(request: Request) {
  const auth = await requireApiUser(request); if ("response" in auth) return auth.response;
  const client = getSupabaseUserClient(request); if (!client) return NextResponse.json({ error: "Knowledge storage is not configured" }, { status: 503 });
  try {
    const body = z.object({ id: z.string().uuid(), status: z.enum(["draft", "approved", "archived"]).optional(), title: z.string().trim().min(1).max(160).optional(), content: z.string().max(50_000).optional() }).refine((value) => value.status || value.title || value.content !== undefined).parse(await request.json());
    const changes = { ...(body.status && { status: body.status }), ...(body.title && { title: body.title }), ...(body.content !== undefined && { content: body.content }), updated_at: new Date().toISOString() };
    const { data, error } = await client.from("knowledge_assets").update(changes).eq("id", body.id).select(fields).single();
    if (error) throw error; return NextResponse.json({ asset: data });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update knowledge" }, { status: 400 }); }
}

export async function DELETE(request: Request) {
  const auth = await requireApiUser(request); if ("response" in auth) return auth.response;
  const client = getSupabaseUserClient(request); if (!client) return NextResponse.json({ error: "Knowledge storage is not configured" }, { status: 503 });
  try {
    const body = z.object({ id: z.string().uuid(), source: z.enum(["asset", "document"]).default("asset") }).parse(await request.json());
    if (body.source === "document") {
      const found = await client.from("knowledge_documents").select("storage_path").eq("id", body.id).single(); if (found.error) throw found.error;
      const removed = await client.from("knowledge_documents").delete().eq("id", body.id); if (removed.error) throw removed.error;
      await client.storage.from("knowledge").remove([found.data.storage_path]);
    } else { const removed = await client.from("knowledge_assets").delete().eq("id", body.id); if (removed.error) throw removed.error; }
    return NextResponse.json({ deleted: true });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to delete knowledge" }, { status: 400 }); }
}
