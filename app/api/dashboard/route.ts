import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function GET() {
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ connected: false, runs: [], usage: [] });
  const today = new Date().toISOString().slice(0, 10);
  const [runsResult, usageResult] = await Promise.all([
    supabase.from("runs").select("id,created_at,task,tier,provider,model,fallback_used,duration_ms,tokens").order("created_at", { ascending: false }).limit(20),
    supabase.from("usage").select("provider,model,requests,tokens").eq("used_on", today),
  ]);
  if (runsResult.error || usageResult.error) return NextResponse.json({ error: runsResult.error?.message ?? usageResult.error?.message }, { status: 500 });
  return NextResponse.json({ connected: true, runs: runsResult.data ?? [], usage: usageResult.data ?? [] });
}
