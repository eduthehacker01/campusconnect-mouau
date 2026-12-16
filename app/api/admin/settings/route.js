import { NextResponse } from "next/server";
import { ADMIN_ROLES, requireAdminRole } from "@/lib/server/adminAuth";
import { getPlatformSettings, logAdminAction } from "@admin/server/auditAndAlerts";
import { normalizeAdSettings } from "@/lib/constants/advertising";

export async function GET(request) {
  const auth = await requireAdminRole(request, [ADMIN_ROLES.SUPER_ADMIN]);
  if (auth.error) {
    return NextResponse.json(
      { error: "Only Super Admins may access global system settings." },
      { status: auth.status }
    );
  }

  const { service } = auth;
  const [platformSettings, adRes] = await Promise.all([
    getPlatformSettings(service),
    service.from("ad_settings").select("*").eq("id", 1).maybeSingle(),
  ]);

  return NextResponse.json({
    ok: true,
    platformSettings,
    adSettings: normalizeAdSettings(adRes.data),
  });
}

export async function PATCH(request) {
  const auth = await requireAdminRole(request, [ADMIN_ROLES.SUPER_ADMIN]);
  if (auth.error) {
    return NextResponse.json(
      { error: "Only Super Admins may modify global system settings." },
      { status: auth.status }
    );
  }

  const { user: adminUser, role: adminRole, service } = auth;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid settings payload." }, { status: 400 });
  }

  const nowIso = new Date().toISOString();
  const current = await getPlatformSettings(service);

  const nextSuspHours = Math.min(720, Math.max(1, Number(body.default_suspension_hours) || current.default_suspension_hours));
  const nextElevated = Math.min(50, Math.max(2, Number(body.elevated_report_threshold) || current.elevated_report_threshold));
  const nextHigh = Math.min(80, Math.max(nextElevated + 1, Number(body.high_priority_report_threshold) || current.high_priority_report_threshold));
  const nextCritical = Math.min(100, Math.max(nextHigh + 1, Number(body.critical_report_threshold) || current.critical_report_threshold));

  const platformPatch = {
    id: 1,
    default_suspension_hours: nextSuspHours,
    elevated_report_threshold: nextElevated,
    high_priority_report_threshold: nextHigh,
    critical_report_threshold: nextCritical,
    auto_flag_on_critical_reports: body.auto_flag_on_critical_reports !== false,
    require_deletion_reason: body.require_deletion_reason !== false,
    appeals_enabled: body.appeals_enabled !== false,
    verification_auto_notify: body.verification_auto_notify !== false,
    updated_by: adminUser.id,
    updated_at: nowIso,
  };

  let { error: platErr } = await service.from("platform_settings").upsert(platformPatch, { onConflict: "id" });
  if (platErr) {
    // Fallback if migration 053 columns aren't added yet on platform_settings
    const baseRes = await service
      .from("platform_settings")
      .upsert(
        {
          id: 1,
          default_suspension_hours: nextSuspHours,
          elevated_report_threshold: nextElevated,
          high_priority_report_threshold: nextHigh,
          critical_report_threshold: nextCritical,
          updated_by: adminUser.id,
          updated_at: nowIso,
        },
        { onConflict: "id" }
      );
    platErr = baseRes.error;
  }

  if (platErr) {
    return NextResponse.json({ error: platErr.message || "Could not update platform settings." }, { status: 400 });
  }

  // Update advertising settings if included
  if (
    body.standard_daily_price_ngn !== undefined ||
    body.fullscreen_daily_price_ngn !== undefined ||
    body.max_duration_days !== undefined
  ) {
    const adCurrRes = await service.from("ad_settings").select("*").eq("id", 1).maybeSingle();
    const curAd = normalizeAdSettings(adCurrRes.data);
    await service.from("ad_settings").upsert(
      {
        id: 1,
        standard_daily_price_ngn: Math.max(100, Number(body.standard_daily_price_ngn) || curAd.standard_daily_price_ngn),
        fullscreen_daily_price_ngn: Math.max(500, Number(body.fullscreen_daily_price_ngn) || curAd.fullscreen_daily_price_ngn),
        min_duration_days: Math.max(1, Number(body.min_duration_days) || curAd.min_duration_days),
        max_duration_days: Math.min(90, Math.max(1, Number(body.max_duration_days) || curAd.max_duration_days)),
        launch_frequency_hours: Math.max(1, Number(body.launch_frequency_hours) || curAd.launch_frequency_hours),
        launch_countdown_seconds: Math.max(3, Number(body.launch_countdown_seconds) || curAd.launch_countdown_seconds),
        standard_enabled: body.standard_enabled !== undefined ? Boolean(body.standard_enabled) : curAd.standard_enabled,
        fullscreen_enabled: body.fullscreen_enabled !== undefined ? Boolean(body.fullscreen_enabled) : curAd.fullscreen_enabled,
        updated_by: adminUser.id,
        updated_at: nowIso,
      },
      { onConflict: "id" }
    );
  }

  await logAdminAction(service, {
    adminId: adminUser.id,
    adminRole,
    action: "system_settings_updated",
    targetType: "platform_settings",
    targetId: "1",
    reason: "Updated moderation thresholds and platform settings",
    metadata: platformPatch,
  });

  const [updatedPlat, updatedAd] = await Promise.all([
    getPlatformSettings(service),
    service.from("ad_settings").select("*").eq("id", 1).maybeSingle(),
  ]);

  return NextResponse.json({
    ok: true,
    platformSettings: updatedPlat,
    adSettings: normalizeAdSettings(updatedAd.data),
  });
}
