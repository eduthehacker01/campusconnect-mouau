import { NextResponse } from "next/server";
import { ADMIN_ROLES, requireAdminRole } from "@/lib/server/adminAuth";
import { logAdminAction, notifyPlatformUser } from "@admin/server/auditAndAlerts";

const MOD_AND_SUPER = [ADMIN_ROLES.SUPER_ADMIN, ADMIN_ROLES.MODERATOR];

export async function GET(request) {
  const auth = await requireAdminRole(request, MOD_AND_SUPER);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { service } = auth;
  const { searchParams } = new URL(request.url);
  const statusFilter = (searchParams.get("status") || "all").toLowerCase();

  let query = service
    .from("moderation_appeals")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  if (["pending", "under_review", "approved", "rejected"].includes(statusFilter)) {
    query = query.eq("status", statusFilter);
  }

  const { data: appeals, error } = await query;
  if (error) {
    return NextResponse.json({ ok: true, appeals: [], migrationPending: true });
  }

  const uids = Array.from(new Set((appeals || []).map((a) => a.user_id).filter(Boolean)));
  const profileMap = new Map();
  if (uids.length > 0) {
    const { data: profs } = await service
      .from("profiles")
      .select("id, full_name, username, email, account_status, suspended_until, suspension_reason, ban_reason, kyc_status")
      .in("id", uids);
    for (const p of profs || []) profileMap.set(p.id, p);
  }

  return NextResponse.json({
    ok: true,
    appeals: (appeals || []).map((a) => ({
      ...a,
      appellant: profileMap.get(a.user_id) || null,
    })),
  });
}

export async function PATCH(request) {
  const auth = await requireAdminRole(request, MOD_AND_SUPER);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { user: adminUser, role: adminRole, service } = auth;
  const body = await request.json().catch(() => null);
  const appealId = String(body?.appealId || "").trim();
  const action = String(body?.action || "").trim();
  const decisionNote = String(body?.decisionNote || "").trim().slice(0, 1000);
  const restorePenalty = Boolean(body?.restorePenalty);

  if (!appealId || !["under_review", "approve", "reject"].includes(action)) {
    return NextResponse.json({ error: "Invalid appeal action." }, { status: 400 });
  }

  const { data: appeal, error: findErr } = await service
    .from("moderation_appeals")
    .select("*")
    .eq("id", appealId)
    .maybeSingle();

  if (findErr || !appeal) {
    return NextResponse.json({ error: "Appeal record not found." }, { status: 404 });
  }

  if (action === "approve" && appeal.appeal_type === "ban" && restorePenalty && adminRole !== ADMIN_ROLES.SUPER_ADMIN) {
    return NextResponse.json(
      { error: "Only Super Admins may restore a permanently banned account." },
      { status: 403 }
    );
  }

  const nextStatus =
    action === "approve" ? "approved" : action === "reject" ? "rejected" : "under_review";

  let actionTaken = action === "approve" ? "Appeal approved" : action === "reject" ? "Appeal rejected" : "Under review";
  if (action === "approve" && restorePenalty) {
    if (appeal.appeal_type === "suspension") {
      await service
        .from("profiles")
        .update({
          account_status: "active",
          suspended_until: null,
          suspension_reason: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", appeal.user_id);
      actionTaken = "Suspension lifted & account restored";
    } else if (appeal.appeal_type === "ban" && adminRole === ADMIN_ROLES.SUPER_ADMIN) {
      await service
        .from("profiles")
        .update({
          account_status: "active",
          banned_at: null,
          ban_reason: null,
          banned_by: null,
          is_public: true,
          updated_at: new Date().toISOString(),
        })
        .eq("id", appeal.user_id);
      actionTaken = "Permanent ban reversed & account restored";
    }
  }

  const { data: updated, error: updErr } = await service
    .from("moderation_appeals")
    .update({
      status: nextStatus,
      reviewed_by: adminUser.id,
      decision_note: decisionNote || null,
      action_taken: actionTaken,
      updated_at: new Date().toISOString(),
    })
    .eq("id", appealId)
    .select("*")
    .single();

  if (updErr) {
    return NextResponse.json({ error: updErr.message || "Could not update appeal." }, { status: 400 });
  }

  await Promise.all([
    logAdminAction(service, {
      adminId: adminUser.id,
      adminRole,
      action: `appeal_${nextStatus}`,
      targetType: "moderation_appeal",
      targetId: appealId,
      reason: decisionNote || actionTaken,
      metadata: { userId: appeal.user_id, appealType: appeal.appeal_type, restorePenalty },
    }),
    notifyPlatformUser(service, {
      userId: appeal.user_id,
      type: "appeal_decision",
      title: `Appeal Update: ${nextStatus.replace("_", " ").toUpperCase()}`,
      body: decisionNote ? `${actionTaken} — ${decisionNote}` : actionTaken,
      href: "/dashboard/account",
    }),
  ]);

  return NextResponse.json({ ok: true, appeal: updated });
}
