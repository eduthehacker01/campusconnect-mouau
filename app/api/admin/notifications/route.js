import { NextResponse } from "next/server";
import { ADMIN_ROLES, requireAdminRole } from "@/lib/server/adminAuth";

export const dynamic = "force-dynamic";

const ALL_ADMIN_ROLES = [
  ADMIN_ROLES.SUPER_ADMIN,
  ADMIN_ROLES.MODERATOR,
  ADMIN_ROLES.SUPPORT_ADMIN,
];

export async function GET(request) {
  const auth = await requireAdminRole(request, ALL_ADMIN_ROLES);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { user, role, service } = auth;
  const { searchParams } = new URL(request.url);
  const unreadOnly = searchParams.get("unreadOnly") === "1";

  let query = service
    .from("admin_notifications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(120);

  if (unreadOnly) query = query.eq("is_read", false);

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ ok: true, notifications: [], unreadCount: 0, migrationPending: true });
  }

  const visible = (data || []).filter((n) => {
    if (n.target_admin_id && n.target_admin_id !== user.id) return false;
    if (role !== ADMIN_ROLES.SUPER_ADMIN && n.target_role && n.target_role !== role) return false;
    return true;
  });

  return NextResponse.json({
    ok: true,
    notifications: visible,
    unreadCount: visible.filter((n) => !n.is_read).length,
  });
}

export async function PATCH(request) {
  const auth = await requireAdminRole(request, ALL_ADMIN_ROLES);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { user, service } = auth;
  const body = await request.json().catch(() => null);
  const nowIso = new Date().toISOString();

  if (body?.markAllRead) {
    await service
      .from("admin_notifications")
      .update({ is_read: true, read_by: user.id, read_at: nowIso })
      .eq("is_read", false);
    return NextResponse.json({ ok: true });
  }

  const notificationId = String(body?.notificationId || "").trim();
  const isRead = body?.isRead !== false;
  if (!notificationId) {
    return NextResponse.json({ error: "notificationId is required." }, { status: 400 });
  }

  const { error } = await service
    .from("admin_notifications")
    .update({
      is_read: isRead,
      read_by: isRead ? user.id : null,
      read_at: isRead ? nowIso : null,
    })
    .eq("id", notificationId);

  if (error) {
    return NextResponse.json({ error: error.message || "Could not update notification." }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
