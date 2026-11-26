import { NextResponse } from "next/server";
import { z } from "zod";
import { brandKitSchema, templateSchema } from "@/lib/library";
import { getSupabaseAdmin } from "@/lib/supabase";
import { requireApiUser } from "@/lib/auth";

const writeSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("brand"), value: brandKitSchema }),
  z.object({ type: z.literal("template"), value: templateSchema }),
]);

export async function GET(request: Request) {
  const auth = await requireApiUser(request);
  if ("response" in auth) return auth.response;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ connected: false, brands: [], templates: [] });
  const [brandsResult, templatesResult] = await Promise.all([
    supabase.from("brand_kits").select("id,name,kit").order("name"),
    supabase.from("templates").select("id,brand_kit_id,name,version,schema").order("name"),
  ]);
  if (brandsResult.error || templatesResult.error) return NextResponse.json({ error: brandsResult.error?.message ?? templatesResult.error?.message }, { status: 500 });
  return NextResponse.json({
    connected: true,
    brands: (brandsResult.data ?? []).map((row) => ({ id: row.id, name: row.name, ...(row.kit as object) })),
    templates: (templatesResult.data ?? []).map((row) => ({ id: row.id, brandKitId: row.brand_kit_id, name: row.name, version: row.version, ...(row.schema as object) })),
  });
}

export async function POST(request: Request) {
  const auth = await requireApiUser(request);
  if ("response" in auth) return auth.response;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  try {
    const body = writeSchema.parse(await request.json());
    if (body.type === "brand") {
      const { id, name, ...kit } = body.value;
      const { error } = await supabase.from("brand_kits").upsert({ id, name, kit });
      if (error) throw error;
    } else {
      const { id, brandKitId, name, version, ...schema } = body.value;
      const { error } = await supabase.from("templates").upsert({ id, brand_kit_id: brandKitId, name, version, schema });
      if (error) throw error;
    }
    return NextResponse.json({ saved: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to save" }, { status: 400 });
  }
}
