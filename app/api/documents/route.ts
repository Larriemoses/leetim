import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { extractDocument, safeStorageName } from "@/lib/document-ingestion";
import { getSupabaseAdmin, getSupabaseUserClient } from "@/lib/supabase";

export async function GET(request: Request) {
  const auth = await requireApiUser(request); if ("response" in auth) return auth.response;
  const client = getSupabaseUserClient(request); if (!client) return NextResponse.json({ error: "Knowledge storage is not configured" }, { status: 503 });
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Document id is required" }, { status: 400 });
  const [document, sections] = await Promise.all([
    client.from("knowledge_documents").select("id,title,mime_type,status").eq("id", id).single(),
    client.from("knowledge_sections").select("content,section_index").eq("document_id", id).order("section_index"),
  ]);
  if (document.error) return NextResponse.json({ error: document.error.message }, { status: 404 });
  if (sections.error) return NextResponse.json({ error: sections.error.message }, { status: 503 });
  return NextResponse.json({ document: { ...document.data, excerpt: (sections.data ?? []).map((section) => section.content).join("\n\n"), chunks: sections.data?.length ?? 0 } });
}

export async function POST(request: Request) {
  const auth = await requireApiUser(request);
  if ("response" in auth) return auth.response;
  const client = getSupabaseUserClient(request);
  const admin = getSupabaseAdmin();
  if (!client || !admin) return NextResponse.json({ error: "Knowledge storage is not configured" }, { status: 503 });
  try {
    const form = await request.formData();
    const file = form.get("file");
    const workspaceId = String(form.get("workspaceId") ?? "");
    if (!(file instanceof File) || !workspaceId) return NextResponse.json({ error: "Choose a workspace and file" }, { status: 400 });
    const { data: membership } = await client.from("workspace_members").select("workspace_id").eq("workspace_id", workspaceId).maybeSingle();
    if (!membership) return NextResponse.json({ error: "Workspace access denied" }, { status: 403 });
    const [sameDocument, sameAsset] = await Promise.all([
      client.from("knowledge_documents").select("id").eq("workspace_id", workspaceId).ilike("title", file.name).maybeSingle(),
      client.from("knowledge_assets").select("id").eq("workspace_id", workspaceId).ilike("title", file.name).maybeSingle(),
    ]);
    if (sameDocument.data || sameAsset.data) return NextResponse.json({ error: "A knowledge item with this name already exists." }, { status: 409 });
    const extracted = await extractDocument(file);
    const storagePath = `${workspaceId}/${crypto.randomUUID()}-${safeStorageName(file.name)}`;
    const uploaded = await client.storage.from("knowledge").upload(storagePath, extracted.bytes, { contentType: file.type, upsert: false });
    if (uploaded.error) throw uploaded.error;
    const inserted = await client.from("knowledge_documents").insert({ workspace_id: workspaceId, title: file.name, original_name: file.name, mime_type: file.type, storage_path: storagePath, content_sha256: extracted.checksum, byte_size: file.size, status: "ready", uploaded_by: auth.user.id }).select("id,title").single();
    if (inserted.error) { await client.storage.from("knowledge").remove([storagePath]); throw inserted.error; }
    const rows = extracted.chunks.map((content, index) => ({ document_id: inserted.data.id, workspace_id: workspaceId, section_index: index, content, token_count: Math.ceil(content.length / 4) }));
    const sectionResult = await admin.from("knowledge_sections").insert(rows);
    if (sectionResult.error) throw sectionResult.error;
    return NextResponse.json({ document: { ...inserted.data, excerpt: extracted.text.slice(0, 20_000), chunks: rows.length } }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to upload document" }, { status: 400 });
  }
}
