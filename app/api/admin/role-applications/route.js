import { NextResponse } from "next/server";
import { ADMIN_ROLES, requireAdminRole } from "@/lib/server/adminAuth";

export const dynamic = "force-dynamic";
import { logAdminAction, notifyPlatformUser } from "@admin/server/auditAndAlerts";
import {
  getProfessionalRoleMeta,
  PROFESSIONAL_ROLE_OPTIONS,
} from "@/lib/constants/accountCategories";

const ALLOWED_ADMIN_MUTATION_ACTIONS = new Set([
  "approve",
  "reject",
  "suspend",
  "restore",
  "request_info",
  "under_review",
]);

function canManageRoleVerification(admin) {
  if (!admin) return false;
  if (admin.role === ADMIN_ROLES.SUPER_ADMIN) return true;
  if (
    admin.role === ADMIN_ROLES.MODERATOR &&
    admin.profile?.admin_permissions?.roles_verify_manage === true
  ) {
    return true;
  }
  return false;
}

function isRoleAppRow(row) {
  return (
    row?.request_kind === "role_application" ||
    Boolean(row?.target_role) ||
    row?.liveness_checks?.request_kind === "role_application" ||
    String(row?.id_document_type || "").startsWith("ROLE_APP:")
  );
}

function getRowTargetRole(row) {
  if (row?.target_role) return row.target_role;
  if (row?.liveness_checks?.target_role) return row.liveness_checks.target_role;
  const idType = String(row?.id_document_type || "");
  if (idType.startsWith("ROLE_APP:")) return idType.slice("ROLE_APP:".length);
  return row?.category || null;
}

function getRowDocPaths(row) {
  const rawPaths = [];
  const candidates = [
    ...(Array.isArray(row?.supporting_doc_paths) ? row.supporting_doc_paths : []),
    ...(Array.isArray(row?.liveness_checks?.supporting_doc_paths)
      ? row.liveness_checks.supporting_doc_paths
      : []),
    row?.id_document_path,
  ];
  for (const p of candidates) {
    if (p && !rawPaths.includes(p)) rawPaths.push(p);
  }
  return rawPaths;
}

async function batchSignVerificationPaths(service, rows) {
  const signedMap = new Map();
  const uniquePaths = [];
  const seen = new Set();
  for (const row of rows) {
    for (const p of getRowDocPaths(row)) {
      if (p && !seen.has(p)) {
        seen.add(p);
        uniquePaths.push(p);
      }
    }
  }
  if (!uniquePaths.length) return signedMap;
  try {
    const { data } = await service.storage
      .from("verification-docs")
      .createSignedUrls(uniquePaths, 900);
    for (const entry of data || []) {
      if (entry?.path && entry?.signedUrl) {
        signedMap.set(entry.path, entry.signedUrl);
      }
    }
  } catch {}
  return signedMap;
}

async function fetchApplicantProfiles(service, userIds) {
  const map = new Map();
  if (!userIds.length) return map;

  let res = await service
    .from("profiles")
    .select(
      "id, full_name, username, email, avatar_url, kyc_status, student_status, professional_role, approved_roles, role_statuses, campus_location, account_status, created_at, is_verified_blogger"
    )
    .in("id", userIds);

  if (res.error) {
    res = await service
      .from("profiles")
      .select(
        "id, full_name, username, email, avatar_url, kyc_status, account_category, role, campus_location, account_status, created_at, is_verified_blogger"
      )
      .in("id", userIds);
  }

  for (const p of res.data || []) {
    map.set(p.id, p);
  }
  return map;
}

export async function GET(request) {
  const admin = await requireAdminRole(request, [
    ADMIN_ROLES.SUPER_ADMIN,
    ADMIN_ROLES.MODERATOR,
  ]);
  if (admin.error) {
    return NextResponse.json({ error: admin.error }, { status: admin.status });
  }

  const { searchParams } = new URL(request.url);
  const roleFilter = (searchParams.get("role") || "all").trim().toLowerCase();
  const statusFilter = (searchParams.get("status") || "all").trim().toLowerCase();
  const search = (searchParams.get("search") || "").trim().toLowerCase();

  let allReqRows = null;
  let reqErr = null;

  const primaryRes = await admin.service
    .from("verification_requests")
    .select(
      "id, user_id, category, request_kind, target_role, supporting_info, id_document_type, id_document_path, supporting_doc_paths, application_data, liveness_checks, status, reviewer_notes, suspension_reason, created_at, reviewed_at, suspended_at"
    )
    .order("created_at", { ascending: false })
    .limit(120);
  allReqRows = primaryRes.data;
  reqErr = primaryRes.error;

  // Fallback when migration 065 columns (request_kind, target_role, etc.) have not been applied yet
  if (reqErr) {
    const pre065Res = await admin.service
      .from("verification_requests")
      .select(
        "id, user_id, category, supporting_info, id_document_type, id_document_path, liveness_checks, status, reviewer_notes, created_at, reviewed_at"
      )
      .order("created_at", { ascending: false })
      .limit(120);
    allReqRows = pre065Res.data;
    reqErr = pre065Res.error;
  }

  if (reqErr) {
    const coreRes = await admin.service
      .from("verification_requests")
      .select(
        "id, user_id, category, supporting_info, status, reviewer_notes, created_at, updated_at"
      )
      .order("created_at", { ascending: false })
      .limit(120);
    allReqRows = coreRes.data;
    reqErr = coreRes.error;
  }

  if (reqErr) {
    return NextResponse.json({ error: reqErr.message }, { status: 500 });
  }

  const roleApps = (allReqRows || []).filter(isRoleAppRow).filter((row) => {
    const rKey = String(getRowTargetRole(row) || "").toLowerCase();
    const lcStatus = String(row?.liveness_checks?.role_status || "").toLowerCase();
    const effectiveStatus = lcStatus || String(row.status || "").toLowerCase();
    if (roleFilter !== "all" && rKey !== roleFilter) return false;
    if (statusFilter !== "all" && effectiveStatus !== statusFilter) return false;
    return true;
  });

  const userIds = Array.from(
    new Set(roleApps.map((r) => r.user_id).filter(Boolean))
  );
  const canManage = canManageRoleVerification(admin);

  const [profilesMap, historyRes, signedUrlMap] = await Promise.all([
    fetchApplicantProfiles(admin.service, userIds),
    admin.service
      .from("admin_activity_logs")
      .select("id, admin_id, admin_role, action, target_type, target_id, reason, metadata, created_at")
      .in("target_type", ["role_application", "user_role"])
      .order("created_at", { ascending: false })
      .limit(30),
    canManage ? batchSignVerificationPaths(admin.service, roleApps) : Promise.resolve(new Map()),
  ]);

  const historyRows = historyRes?.data || [];

  const enriched = roleApps.map((row) => {
    const lc =
      row?.liveness_checks && typeof row.liveness_checks === "object"
        ? row.liveness_checks
        : {};
    const applicant = profilesMap.get(row.user_id) || null;
    const signedDocs = canManage
      ? getRowDocPaths(row)
          .map((path) => {
            const url = signedUrlMap.get(path);
            return url
              ? { path, url, isPdf: String(path).toLowerCase().endsWith(".pdf") }
              : null;
          })
          .filter(Boolean)
      : [];
    const targetRole = getRowTargetRole(row);
    const roleMeta = getProfessionalRoleMeta(targetRole);
    const appData =
      row.application_data && Object.keys(row.application_data).length > 0
        ? row.application_data
        : lc.application_data || {};

    return {
      ...row,
      target_role: targetRole,
      role_label: roleMeta.label,
      application_data: appData,
      status: lc.role_status || row.status,
      suspension_reason: row.suspension_reason || lc.suspension_reason || null,
      applicant,
      signed_docs: signedDocs,
    };
  });

  const filtered = search
    ? enriched.filter((item) => {
        const hay = [
          item.applicant?.full_name,
          item.applicant?.username,
          item.applicant?.email,
          item.application_data?.full_name,
          item.application_data?.agency_name,
          item.application_data?.operating_location,
          item.role_label,
          item.supporting_info,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return hay.includes(search);
      })
    : enriched;

  return NextResponse.json({
    applications: filtered,
    history: historyRows || [],
    canManage,
    roles: PROFESSIONAL_ROLE_OPTIONS.filter((r) => r.supportsApplication),
  });
}

export async function PATCH(request) {
  const admin = await requireAdminRole(request, [
    ADMIN_ROLES.SUPER_ADMIN,
    ADMIN_ROLES.MODERATOR,
  ]);
  if (admin.error) {
    return NextResponse.json({ error: admin.error }, { status: admin.status });
  }

  if (!canManageRoleVerification(admin)) {
    return NextResponse.json(
      {
        error:
          "Only Super Admins or explicitly authorised administrators can approve, reject, suspend, or restore role permissions.",
      },
      { status: 403 }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const action = String(body?.action || "").toLowerCase();
  const grantVerificationBadge = Boolean(body?.grantVerificationBadge);
  const requestId = body?.requestId ? String(body.requestId) : null;
  const notes = String(body?.notes || "").trim();

  if (!ALLOWED_ADMIN_MUTATION_ACTIONS.has(action)) {
    return NextResponse.json(
      { error: "Invalid administrative role action." },
      { status: 400 }
    );
  }

  if ((action === "reject" || action === "suspend" || action === "request_info") && notes.length < 4) {
    return NextResponse.json(
      { error: "Please provide a clear reason or instructions (at least 4 characters)." },
      { status: 400 }
    );
  }

  let appRow = null;
  let targetUserId = body?.userId ? String(body.userId) : null;
  let rawRole = body?.targetRole ? String(body.targetRole) : null;

  if (requestId) {
    const { data, error } = await admin.service
      .from("verification_requests")
      .select("*")
      .eq("id", requestId)
      .maybeSingle();
    if (error || !data) {
      return NextResponse.json(
        { error: "Role application record not found." },
        { status: 404 }
      );
    }
    appRow = data;
    targetUserId = data.user_id;
    rawRole = getRowTargetRole(data);
  }

  if (!targetUserId || !rawRole) {
    return NextResponse.json(
      { error: "Target user and role are required." },
      { status: 400 }
    );
  }

  if (targetUserId === admin.user.id) {
    return NextResponse.json(
      {
        error:
          "Administrators cannot approve, restore, or alter their own role permissions.",
      },
      { status: 403 }
    );
  }

  const roleMeta = getProfessionalRoleMeta(rawRole);
  if (!roleMeta?.supportsApplication) {
    return NextResponse.json(
      { error: "Invalid verification role target." },
      { status: 400 }
    );
  }

  // Safely read profile (works with or without migration 065)
  let profRes = await admin.service
    .from("profiles")
    .select("id, full_name, approved_roles, role_statuses, is_verified_blogger")
    .eq("id", targetUserId)
    .maybeSingle();

  if (profRes.error) {
    profRes = await admin.service
      .from("profiles")
      .select("id, full_name, is_verified_blogger")
      .eq("id", targetUserId)
      .maybeSingle();
  }

  const userProfile = profRes.data;
  if (!userProfile) {
    return NextResponse.json(
      { error: "Applicant profile not found." },
      { status: 404 }
    );
  }

  const currentApproved = Array.isArray(userProfile.approved_roles)
    ? [...userProfile.approved_roles]
    : [];
  const currentStatuses =
    userProfile.role_statuses && typeof userProfile.role_statuses === "object"
      ? { ...userProfile.role_statuses }
      : {};
  const previousStatus = currentStatuses[roleMeta.key] || appRow?.status || "not_applied";

  const nowIso = new Date().toISOString();
  let nextApproved = [...currentApproved];
  let nextStatusKey = previousStatus;
  let reqStatusUpdate = null;
  let profileExtra = {};
  let reqExtra = {};
  let notifyTitle = "";
  let notifyBody = "";

  if (action === "approve" || action === "restore") {
    if (!nextApproved.includes(roleMeta.key)) {
      nextApproved.push(roleMeta.key);
    }
    nextStatusKey = "approved";
    reqStatusUpdate = "approved";
    if (roleMeta.key === "blogger_creator") {
      profileExtra.is_verified_blogger = true;
    }
    if (grantVerificationBadge) {
      profileExtra.kyc_status = "approved";
    }
    if (action === "restore") {
      reqExtra = {
        suspended_at: null,
        suspended_by: null,
        suspension_reason: null,
      };
    }
    notifyTitle =
      action === "restore"
        ? `${roleMeta.label} Role Restored`
        : `${roleMeta.label} Verification Approved`;
    notifyBody =
      action === "restore"
        ? `Your ${roleMeta.label} privileges have been restored by an administrator.`
        : grantVerificationBadge
        ? `Congratulations! Your ${roleMeta.label} role was approved and your Verification Badge is active.`
        : `Congratulations! You are now verified for ${roleMeta.label}.`;
  } else if (action === "reject") {
    nextApproved = nextApproved.filter((r) => r !== roleMeta.key);
    nextStatusKey = "rejected";
    reqStatusUpdate = "rejected";
    if (roleMeta.key === "blogger_creator") {
      profileExtra.is_verified_blogger = false;
    }
    notifyTitle = `${roleMeta.label} Application Rejected`;
    notifyBody = `Your ${roleMeta.label} application was rejected: ${notes}`;
  } else if (action === "suspend") {
    nextApproved = nextApproved.filter((r) => r !== roleMeta.key);
    nextStatusKey = "suspended";
    reqStatusUpdate = "suspended";
    if (roleMeta.key === "blogger_creator") {
      profileExtra.is_verified_blogger = false;
    }
    reqExtra = {
      suspended_at: nowIso,
      suspended_by: admin.user.id,
      suspension_reason: notes,
    };
    notifyTitle = `${roleMeta.label} Privileges Suspended`;
    notifyBody = `Your ${roleMeta.label} publishing privileges have been suspended: ${notes}`;
  } else if (action === "request_info") {
    nextStatusKey = "pending";
    reqStatusUpdate = "info_requested";
    notifyTitle = `More Information Needed (${roleMeta.label})`;
    notifyBody = notes;
  } else if (action === "under_review") {
    nextStatusKey = "pending";
    reqStatusUpdate = "pending";
  }

  const nextStatuses = {
    ...currentStatuses,
    [roleMeta.key]: nextStatusKey,
  };

  // Try updating 065 role columns on profiles; if schema is pre-065, update safe extra flags
  const profUpdateRes = await admin.service
    .from("profiles")
    .update({
      approved_roles: nextApproved,
      role_statuses: nextStatuses,
      ...profileExtra,
      updated_at: nowIso,
    })
    .eq("id", targetUserId);

  if (profUpdateRes.error && Object.keys(profileExtra).length > 0) {
    await admin.service
      .from("profiles")
      .update({
        ...profileExtra,
        updated_at: nowIso,
      })
      .eq("id", targetUserId);
  }

  // Update verification_requests record (resilient whether 065 columns exist or not)
  const targetReqId = appRow?.id;
  if (targetReqId && reqStatusUpdate) {
    const existingLiveness =
      appRow.liveness_checks && typeof appRow.liveness_checks === "object"
        ? appRow.liveness_checks
        : {};
    const nextLiveness = {
      ...existingLiveness,
      request_kind: "role_application",
      target_role: roleMeta.key,
      role_label: roleMeta.label,
      role_status: nextStatusKey,
      ...(action === "suspend"
        ? { suspended_at: nowIso, suspension_reason: notes }
        : action === "restore"
        ? { suspended_at: null, suspension_reason: null }
        : {}),
    };

    const fullReqUpd = await admin.service
      .from("verification_requests")
      .update({
        status: reqStatusUpdate,
        reviewer_notes: notes || appRow.reviewer_notes || null,
        reviewer_id: admin.user.id,
        reviewed_at: nowIso,
        liveness_checks: nextLiveness,
        updated_at: nowIso,
        ...reqExtra,
      })
      .eq("id", targetReqId);

    if (fullReqUpd.error) {
      const legacyStatus =
        reqStatusUpdate === "suspended"
          ? "rejected"
          : reqStatusUpdate === "info_requested"
          ? "under_review"
          : reqStatusUpdate;
      await admin.service
        .from("verification_requests")
        .update({
          status: legacyStatus,
          reviewer_notes: notes || appRow.reviewer_notes || null,
          liveness_checks: nextLiveness,
          updated_at: nowIso,
        })
        .eq("id", targetReqId);
    }
  }

  await logAdminAction(admin.service, {
    adminId: admin.user.id,
    adminRole: admin.role,
    action: `role_verification_${action}`,
    targetType: "role_application",
    targetId: targetReqId || `${targetUserId}:${roleMeta.key}`,
    reason: notes || `${action} ${roleMeta.label}`,
    metadata: {
      user_id: targetUserId,
      target_role: roleMeta.key,
      role_label: roleMeta.label,
      previous_status: previousStatus,
      next_status: nextStatusKey,
    },
  });

  if (notifyTitle) {
    await notifyPlatformUser(admin.service, {
      userId: targetUserId,
      type: "verification",
      title: notifyTitle,
      body: notifyBody,
      href: "/dashboard/account#roles",
    });
  }

  return NextResponse.json({
    ok: true,
    userId: targetUserId,
    targetRole: roleMeta.key,
    status: nextStatusKey,
    approvedRoles: nextApproved,
  });
}
