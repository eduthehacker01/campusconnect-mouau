import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Lightweight public health/keep-alive endpoint for uptime monitors.
 * Touches Supabase with a minimal query so free-tier projects stay awake.
 */
export async function GET() {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, db: "unconfigured", ts: new Date().toISOString() },
      { status: 503 }
    );
  }

  const start = Date.now();
  const { error } = await supabase
    .from("profiles")
    .select("id", { head: true, count: "exact" })
    .limit(1);

  if (error) {
    return NextResponse.json(
      { ok: false, db: "error", ts: new Date().toISOString() },
      { status: 503 }
    );
  }

  return NextResponse.json({
    ok: true,
    db: "up",
    latencyMs: Date.now() - start,
    ts: new Date().toISOString(),
  });
}
