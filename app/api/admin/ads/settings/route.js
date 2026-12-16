import { NextResponse } from "next/server";
import { ADMIN_ROLES, requireAdminRole } from "@/lib/server/adminAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { DEFAULT_AD_SETTINGS, normalizeAdSettings } from "@/lib/constants/advertising";

export const dynamic = "force-dynamic";

export async function GET() {
  const anon = getSupabaseServerClient();
  if (!anon) {
    return NextResponse.json({ settings: DEFAULT_AD_SETTINGS });
  }
  try {
    const { data } = await anon
      .from("ad_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();
    return NextResponse.json({ settings: normalizeAdSettings(data) });
  } catch {
    return NextResponse.json({ settings: DEFAULT_AD_SETTINGS });
  }
}

export async function PATCH(request) {
  const admin = await requireAdminRole(request, [ADMIN_ROLES.SUPER_ADMIN]);
  if (admin.error) {
    return NextResponse.json({ error: admin.error }, { status: admin.status });
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid settings payload." }, { status: 400 });
  }

  const standardDaily = Math.floor(Number(body.standard_daily_price_ngn));
  const fullscreenDaily = Math.floor(Number(body.fullscreen_daily_price_ngn));
  const minDays = Math.floor(Number(body.min_duration_days));
  const maxDays = Math.floor(Number(body.max_duration_days));
  const freqHours = Math.floor(Number(body.launch_frequency_hours));
  const countdownSec = Math.floor(Number(body.launch_countdown_seconds));

  if (!Number.isFinite(standardDaily) || standardDaily < 100) {
    return NextResponse.json({ error: "Standard daily price must be at least ₦100." }, { status: 400 });
  }
  if (!Number.isFinite(fullscreenDaily) || fullscreenDaily < 500) {
    return NextResponse.json({ error: "Full-screen daily price must be at least ₦500." }, { status: 400 });
  }
  if (!Number.isFinite(minDays) || minDays < 1 || !Number.isFinite(maxDays) || maxDays < minDays || maxDays > 90) {
    return NextResponse.json({ error: "Duration bounds must be between 1 and 90 days." }, { status: 400 });
  }
  if (!Number.isFinite(freqHours) || freqHours < 1 || freqHours > 168) {
    return NextResponse.json({ error: "Launch frequency cap must be between 1 and 168 hours." }, { status: 400 });
  }
  if (!Number.isFinite(countdownSec) || countdownSec < 3 || countdownSec > 15) {
    return NextResponse.json({ error: "Skip Ad countdown must be between 3 and 15 seconds." }, { status: 400 });
  }

  const payload = {
    id: 1,
    standard_daily_price_ngn: standardDaily,
    fullscreen_daily_price_ngn: fullscreenDaily,
    min_duration_days: minDays,
    max_duration_days: maxDays,
    launch_frequency_hours: freqHours,
    launch_countdown_seconds: countdownSec,
    standard_enabled: body.standard_enabled !== false,
    fullscreen_enabled: body.fullscreen_enabled !== false,
    updated_by: admin.user.id,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await admin.service
    .from("ad_settings")
    .upsert(payload, { onConflict: "id" })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, settings: normalizeAdSettings(data) });
}
