import { NextResponse } from "next/server";
import { ADMIN_ROLES, requireAdminRole } from "@/lib/server/adminAuth";
import { ADMIN_ROLE_META, ROLE_PERMISSIONS } from "@admin/constants/roles";
import { logAdminAction, notifyPlatformUser } from "@admin/server/auditAndAlerts";

export async function GET(request) {
  const auth = await requireAdminRole(request, [ADMIN_ROLES.SUPER_ADMIN]);
  if (auth.error) {
    return NextResponse.json(
      { error: "Only Super Admins may view and manage administrator roles." },
      { status: auth.status }
    );
  }

  const { service } = auth;
  const { data: admins, error } = await service
    .from("profiles")
    .select("id, full_name, username, email, avatar_url, is_admin, admin_role, account_status, created_at")
    .or("admin_role.not.is.null,is_admin.eq.true")
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message || "Could not load administrators." }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    admins: admins || [],
    roleMeta: ADMIN_ROLE_META,
    rolePermissions: ROLE_PERMISSIONS,
  });
}

export async function PATCH(request) {
  const auth = await requireAdminRole(request, [ADMIN_ROLES.SUPER_ADMIN]);
  if (auth.error) {
    return NextResponse.json(
      { error: "Only Super Admins may modify administrator roles and permissions." },
      { status: auth.status }
    );
  }

  const { user: adminUser, role: callerRole, service } = auth;
  const body = await request.json().catch(() => null);
  const identifier = String(body?.identifier || body?.userId || "").trim();
  const nextRole = String(body?.role || "").trim();
  const reason = String(body?.reason || "").trim().slice(0, 300);

  if (!identifier) {
    return NextResponse.json({ error: "Provide a user ID, email, or username." }, { status: 400 });
  }
  if (!["super_admin", "moderator", "support_admin", "revoke"].includes(nextRole)) {
    return NextResponse.json({ error: "Invalid administrator role." }, { status: 400 });
  }

  // Locate target user by UUID, email, or username
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(identifier);
  let targetQuery = service
    .from("profiles")
    .select("id, full_name, username, email, is_admin, admin_role, account_status");
  targetQuery = isUuid
    ? targetQuery.eq("id", identifier)
    : identifier.includes("@")
    ? targetQuery.ilike("email", identifier)
    : targetQuery.ilike("username", identifier.replace(/^@/, ""));

  const { data: target, error: findErr } = await targetQuery.maybeSingle();
  if (findErr || !target) {
    return NextResponse.json({ error: "User account not found." }, { status: 404 });
  }
  if (target.account_status && target.account_status !== "active") {
    return NextResponse.json(
      { error: `Cannot assign an administrator role to a ${target.account_status} account.` },
      { status: 400 }
    );
  }

  // Prevent accidental removal or demotion of the last active Super Admin
  const currentlySuper = target.admin_role === ADMIN_ROLES.SUPER_ADMIN;
  if (currentlySuper && nextRole !== ADMIN_ROLES.SUPER_ADMIN) {
    const { count } = await service
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("admin_role", ADMIN_ROLES.SUPER_ADMIN)
      .eq("account_status", "active");
    if ((count || 0) <= 1) {
      return NextResponse.json(
        { error: "Cannot demote or remove the last active Super Admin." },
        { status: 400 }
      );
    }
  }

  const updatePatch =
    nextRole === "revoke"
      ? { admin_role: null, is_admin: false, updated_at: new Date().toISOString() }
      : { admin_role: nextRole, is_admin: true, updated_at: new Date().toISOString() };

  const { error: updErr } = await service
    .from("profiles")
    .update(updatePatch)
    .eq("id", target.id);

  if (updErr) {
    return NextResponse.json({ error: updErr.message || "Could not update administrator role." }, { status: 400 });
  }

  await Promise.all([
    logAdminAction(service, {
      adminId: adminUser.id,
      adminRole: callerRole,
      action: nextRole === "revoke" ? "admin_role_revoked" : "admin_role_updated",
      targetType: "user",
      targetId: target.id,
      reason: reason || `Role set to ${nextRole}`,
      metadata: { previousRole: target.admin_role || (target.is_admin ? "moderator" : "none"), nextRole },
    }),
    notifyPlatformUser(service, {
      userId: target.id,
      type: "admin_role",
      title: nextRole === "revoke" ? "Admin Portal Access Removed" : `Admin Role Updated: ${ADMIN_ROLE_META[nextRole]?.label || nextRole}`,
      body: reason || "Updated by a MOUAU Connect Super Admin.",
      href: nextRole === "revoke" ? "/dashboard/account" : "/admin-portal",
    }),
  ]);

  return NextResponse.json({
    ok: true,
    message: nextRole === "revoke" ? "Administrator access removed." : `Updated role to ${ADMIN_ROLE_META[nextRole]?.label || nextRole}.`,
  });
}
