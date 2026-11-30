import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { getSupabaseUserClient } from "@/lib/supabase";

export async function GET(request: Request) {
  const auth = await requireApiUser(request);
  if ("response" in auth) return auth.response;
  const client = getSupabaseUserClient(request);
  if (!client) return NextResponse.json({ error: "Knowledge storage is not configured" }, { status: 503 });
  const { data, error } = await client.from("workspaces").select("id,name,kind,created_at").order("created_at");
  if (error) return NextResponse.json({ error: error.message }, { status: 503 });
  return NextResponse.json({ workspaces: data });
}

export async function POST(request: Request) {
  const auth = await requireApiUser(request);
  if ("response" in auth) return auth.response;
  const client = getSupabaseUserClient(request);
  if (!client) return NextResponse.json({ error: "Knowledge storage is not configured" }, { status: 503 });
  try {
    const body = z.object({ name: z.string().trim().min(1).max(80) }).parse(await request.json());
    const slugBase = body.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70) || "workspace";
    const slug = `${slugBase}-${crypto.randomUUID().slice(0, 8)}`;
    const { data, error } = await client.from("workspaces").insert({ name: body.name, slug, kind: "personal", owner_id: auth.user.id }).select("id,name,kind,created_at").single();
    if (error) throw error;
    return NextResponse.json({ workspace: data }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to create workspace" }, { status: 400 });
  }
}
