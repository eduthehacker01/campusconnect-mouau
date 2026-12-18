import { NextResponse } from "next/server";
import { ADMIN_ROLES, requireAdminRole } from "@/lib/server/adminAuth";
import {
  classifyReportSeverity,
  computeQualifyingReportMap,
  getPlatformSettings,
  logAdminAction,
} from "@admin/server/auditAndAlerts";
import { detectMarketplaceFraudSignals } from "@admin/server/marketplaceFraudDetector";

const ALL_ADMIN_ROLES = [
  ADMIN_ROLES.SUPER_ADMIN,
  ADMIN_ROLES.MODERATOR,
  ADMIN_ROLES.SUPPORT_ADMIN,
];

function normalizeStatus(status) {
  const s = String(status || "pending").toLowerCase();
  if (s === "open") return "pending";
  if (s === "reviewed") return "resolved";
  if (s === "dismissed") return "rejected";
  return s;
}

export async function GET(request) {
  const auth = await requireAdminRole(request, ALL_ADMIN_ROLES);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { service } = auth;
  const { searchParams } = new URL(request.url);
  const statusFilter = (searchParams.get("status") || "all").toLowerCase();
  const targetFilter = (searchParams.get("targetType") || "all").toLowerCase();
  const reportedUserFilter = searchParams.get("reportedUserId")?.trim() || "";

  const settings = await getPlatformSettings(service);
  const qualifyingMap = await computeQualifyingReportMap(service);
  const fraudAlerts = await detectMarketplaceFraudSignals(service, qualifyingMap);

  const [stdRes, datingRes, adminsRes] = await Promise.all([
    service.from("reports").select("*").order("created_at", { ascending: false }).limit(500),
    service.from("dating_reports").select("*").order("created_at", { ascending: false }).limit(300),
    service
      .from("profiles")
      .select("id, full_name, username, admin_role, is_admin")
      .or("admin_role.not.is.null,is_admin.eq.true"),
  ]);

  const userIds = new Set();
  for (const r of stdRes.data || []) {
    if (r.reporter_id) userIds.add(r.reporter_id);
    if (r.reported_user_id) userIds.add(r.reported_user_id);
    if (r.assigned_to) userIds.add(r.assigned_to);
  }
  for (const dr of datingRes.data || []) {
    if (dr.reporter_id) userIds.add(dr.reporter_id);
    if (dr.reported_user) userIds.add(dr.reported_user);
    if (dr.assigned_to) userIds.add(dr.assigned_to);
  }

  const profileMap = new Map();
  if (userIds.size > 0) {
    const { data: profs } = await service
      .from("profiles")
      .select("id, full_name, username, email, account_status, kyc_status")
      .in("id", Array.from(userIds).slice(0, 500));
    for (const p of profs || []) {
      profileMap.set(p.id, p);
    }
  }

  const unified = [
    ...(stdRes.data || []).map((r) => {
      const bucket = r.reported_user_id ? qualifyingMap.get(r.reported_user_id) : null;
      const qCount = bucket?.qualifyingCount || 0;
      return {
        id: r.id,
        sourceTable: "reports",
        reporter_id: r.reporter_id || null,
        reporter: r.reporter_id ? profileMap.get(r.reporter_id) || null : null,
        is_guest_report: Boolean(r.is_guest_report || !r.reporter_id),
        reported_user_id: r.reported_user_id || null,
        reportedUser: r.reported_user_id ? profileMap.get(r.reported_user_id) || null : null,
        target_type: r.target_type,
        target_id: r.target_id,
        target_title: r.target_title || null,
        reason: r.reason,
        details: r.details || null,
        status: normalizeStatus(r.status),
        raw_status: r.status,
        assigned_to: r.assigned_to || null,
        assignee: r.assigned_to ? profileMap.get(r.assigned_to) || null : null,
        internal_notes: r.internal_notes || "",
        decision_note: r.decision_note || "",
        resolved_by: r.resolved_by || null,
        resolved_at: r.resolved_at || null,
        created_at: r.created_at,
        qualifyingCount: qCount,
        severity: classifyReportSeverity(qCount, settings),
      };
    }),
    ...(datingRes.data || []).map((dr) => {
      const bucket = dr.reported_user ? qualifyingMap.get(dr.reported_user) : null;
      const qCount = bucket?.qualifyingCount || 0;
      return {
        id: dr.id,
        sourceTable: "dating_reports",
        reporter_id: dr.reporter_id || null,
        reporter: dr.reporter_id ? profileMap.get(dr.reporter_id) || null : null,
        is_guest_report: false,
        reported_user_id: dr.reported_user || null,
        reportedUser: dr.reported_user ? profileMap.get(dr.reported_user) || null : null,
        target_type: "dating_profile",
        target_id: dr.reported_user,
        target_title: "Dating Profile",
        reason: dr.reason,
        details: dr.details || null,
        status: normalizeStatus(dr.status || "pending"),
        raw_status: dr.status || "pending",
        assigned_to: dr.assigned_to || null,
        assignee: dr.assigned_to ? profileMap.get(dr.assigned_to) || null : null,
        internal_notes: dr.internal_notes || "",
        decision_note: dr.decision_note || "",
        resolved_by: dr.resolved_by || null,
        resolved_at: dr.resolved_at || null,
        created_at: dr.created_at,
        qualifyingCount: qCount,
        severity: classifyReportSeverity(qCount, settings),
      };
    }),
  ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const filtered = unified.filter((item) => {
    if (statusFilter !== "all" && item.status !== statusFilter) return false;
    if (targetFilter !== "all" && item.target_type !== targetFilter) return false;
    if (reportedUserFilter && item.reported_user_id !== reportedUserFilter) return false;
    return true;
  });

  // Build 10-report critical alerts & elevated threshold watchlist
  const thresholdAccounts = [];
  for (const [uid, bucket] of qualifyingMap.entries()) {
    if (bucket.qualifyingCount >= settings.elevated_report_threshold) {
      thresholdAccounts.push({
        userId: uid,
        user: profileMap.get(uid) || { id: uid },
        qualifyingCount: bucket.qualifyingCount,
        totalCount: bucket.totalCount,
        reasons: Array.from(bucket.reasons || []).slice(0, 5),
        severity: classifyReportSeverity(bucket.qualifyingCount, settings),
      });
    }
  }
  thresholdAccounts.sort((a, b) => b.qualifyingCount - a.qualifyingCount);

  return NextResponse.json({
    ok: true,
    reports: filtered,
    thresholdAccounts,
    fraudAlerts,
    thresholds: {
      elevated: settings.elevated_report_threshold,
      high: settings.high_priority_report_threshold,
      critical: settings.critical_report_threshold,
    },
    admins: adminsRes.data || [],
  });
}

export async function PATCH(request) {
  const auth = await requireAdminRole(request, ALL_ADMIN_ROLES);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { user: adminUser, role: adminRole, service } = auth;
  const body = await request.json().catch(() => null);
  const reportId = String(body?.reportId || "").trim();
  const sourceTable = body?.sourceTable === "dating_reports" ? "dating_reports" : "reports";
  const nextStatus = String(body?.status || "").trim().toLowerCase();
  const assignedTo = body?.assignedTo !== undefined ? (body.assignedTo ? String(body.assignedTo) : null) : undefined;
  const internalNotes = body?.internalNotes !== undefined ? String(body.internalNotes || "").trim().slice(0, 1000) : undefined;
  const decisionNote = body?.decisionNote !== undefined ? String(body.decisionNote || "").trim().slice(0, 1000) : undefined;

  if (!reportId) {
    return NextResponse.json({ error: "reportId is required." }, { status: 400 });
  }

  // Support Admin may review/escalate/add notes, while Moderators & Super Admins may resolve/reject
  if (
    adminRole === ADMIN_ROLES.SUPPORT_ADMIN &&
    ["resolved", "rejected"].includes(nextStatus)
  ) {
    return NextResponse.json(
      { error: "Support Admins can inspect, add notes, and escalate reports, while Moderators/Super Admins record final resolutions." },
      { status: 403 }
    );
  }

  const patch = { updated_at: new Date().toISOString() };
  if (["pending", "under_review", "resolved", "rejected", "escalated"].includes(nextStatus)) {
    patch.status = nextStatus;
    if (nextStatus === "resolved" || nextStatus === "rejected") {
      patch.resolved_by = adminUser.id;
      patch.resolved_at = new Date().toISOString();
    }
  }
  if (assignedTo !== undefined) patch.assigned_to = assignedTo;
  if (internalNotes !== undefined) patch.internal_notes = internalNotes;
  if (decisionNote !== undefined) patch.decision_note = decisionNote;

  const { data: updated, error } = await service
    .from(sourceTable)
    .update(patch)
    .eq("id", reportId)
    .select("*")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message || "Could not update report." }, { status: 400 });
  }

  await logAdminAction(service, {
    adminId: adminUser.id,
    adminRole,
    action: nextStatus ? `report_${nextStatus}` : "report_updated",
    targetType: sourceTable,
    targetId: reportId,
    reason: decisionNote || internalNotes || `Status updated to ${nextStatus || "updated"}`,
    metadata: { assignedTo },
  });

  return NextResponse.json({ ok: true, report: updated });
}
