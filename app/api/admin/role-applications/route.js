import { NextResponse } from "next/server";
import { ADMIN_ROLES, requireAdminRole } from "@/lib/server/adminAuth";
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

async function signVerificationPaths(service, row) {
  const rawPaths = [];
  if (Array.isArray(row.supporting_doc_paths)) {
    for (const p of row.supporting_doc_paths) {
      if (p && !rawPaths.includes(p)) rawPaths.push(p);
    }
  }
  if (row.id_document_path && !rawPaths.includes(row.id_document_path)) {
    rawPaths.push(row.id_document_path);
  }

  const signedDocs = [];
  for (const path of rawPaths) {
    try {
      const { data } = await service.storage
        .from("verification-docs")
        .createSignedUrl(path, 900);
      if (data?.signedUrl) {
        signedDocs.push({
          path,
          url: data.signedUrl,
          isPdf: String(path).toLowerCase().endsWith(".pdf"),
        });
      }
    } catch {}
  }
  return signedDocs;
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

  let reqQuery = admin.service
    .from("verification_requests")
    .select("*")
    .or("request_kind.eq.role_application,target_role.not.is.null")
    .order("created_at", { ascending: false })
    .limit(150);

  if (roleFilter !== "all") {
    reqQuery = reqQuery.eq("target_role", roleFilter);
  }
  if (statusFilter !== "all") {
    reqQuery = reqQuery.eq("status", statusFilter);
  }

  const { data: reqRows, error: reqErr } = await reqQuery;
  if (reqErr) {
    return NextResponse.json({ error: reqErr.message }, { status: 500 });
  }

  const userIds = Array.from(
    new Set((reqRows || []).map((r) => r.user_id).filter(Boolean))
  );

  let profilesMap = new Map();
  if (userIds.length > 0) {
    const { data: profileRows } = await admin.service
      .from("profiles")
      .select(
        "id, full_name, username, email, avatar_url, student_status, professional_role, approved_roles, role_statuses, campus_location, account_status, created_at, is_verified_blogger"
      )
      .in("id", userIds);
    for (const p of profileRows || []) {
      profilesMap.set(p.id, p);
    }
  }

  const { data: historyRows } = await admin.service
    .from("admin_activity_logs")
    .select("id, admin_id, admin_role, action, target_type, target_id, reason, metadata, created_at")
    .in("target_type", ["role_application", "user_role"])
    .order("created_at", { ascending: false })
    .limit(80);

  const canManage = canManageRoleVerification(admin);

  const enriched = await Promise.all(
    (reqRows || []).map(async (row) => {
      const applicant = profilesMap.get(row.user_id) || null;
      const signedDocs = canManage
        ? await signVerificationPaths(admin.service, row)
        : [];
      const roleMeta = getProfessionalRoleMeta(row.target_role || row.category);
      return {
        ...row,
        target_role: row.target_role || row.category,
        role_label: roleMeta.label,
        applicant,
        signed_docs: signedDocs,
      };
    })
  );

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
    rawRole = data.target_role || data.category;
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

  const { data: userProfile, error: profErr } = await admin.service
    .from("profiles")
    .select("id, full_name, approved_roles, role_statuses, is_verified_blogger")
    .eq("id", targetUserId)
    .maybeSingle();

  if (profErr || !userProfile) {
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
        : `${roleMeta.label} Role Approved`;
    notifyBody =
      action === "restore"
        ? `Your ${roleMeta.label} privileges have been restored by an administrator.`
        : `Congratulations! Your ${roleMeta.label} verification has been approved.`;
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

  const { error: updProfErr } = await admin.service
    .from("profiles")
    .update({
      approved_roles: nextApproved,
      role_statuses: nextStatuses,
      ...profileExtra,
      updated_at: nowIso,
    })
    .eq("id", targetUserId);

  if (updProfErr) {
    return NextResponse.json(
      { error: updProfErr.message || "Failed to update user role status." },
      { status: 500 }
    );
  }

  if (appRow && reqStatusUpdate) {
    await admin.service
      .from("verification_requests")
      .update({
        status: reqStatusUpdate,
        reviewer_notes: notes || appRow.reviewer_notes || null,
        reviewed_by: admin.user.id,
        reviewed_at: nowIso,
        ...reqExtra,
      })
      .eq("id", appRow.id);
  } else if (!appRow && reqStatusUpdate) {
    // Also update latest matching application row if admin acted by userId+targetRole
    const { data: latestRow } = await admin.service
      .from("verification_requests")
      .select("id")
      .eq("user_id", targetUserId)
      .eq("target_role", roleMeta.key)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latestRow?.id) {
      await admin.service
        .from("verification_requests")
        .update({
          status: reqStatusUpdate,
          reviewer_notes: notes || null,
          reviewed_by: admin.user.id,
          reviewed_at: nowIso,
          ...reqExtra,
        })
        .eq("id", latestRow.id);
    }
  }

  await logAdminAction(admin.service, {
    adminId: admin.user.id,
    adminRole: admin.role,
    action: `role_verification_${action}`,
    targetType: "role_application",
    targetId: appRow?.id || `${targetUserId}:${roleMeta.key}`,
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
