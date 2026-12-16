import { NextResponse } from "next/server";
import { ADMIN_ROLES, requireAdminRole } from "@/lib/server/adminAuth";

const MOD_AND_SUPER = [ADMIN_ROLES.SUPER_ADMIN, ADMIN_ROLES.MODERATOR];

export async function GET(request) {
  const auth = await requireAdminRole(request, MOD_AND_SUPER);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { service } = auth;
  const { searchParams } = new URL(request.url);
  const actionFilter = (searchParams.get("action") || "").trim().toLowerCase();
  const limit = Math.min(300, Math.max(20, Number(searchParams.get("limit")) || 150));

  let query = service
    .from("admin_activity_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (actionFilter) {
    query = query.ilike("action", `%${actionFilter.replace(/[%_]/g, "")}%`);
  }

  const { data: logs, error } = await query;
  if (error) {
    return NextResponse.json({ ok: true, logs: [], migrationPending: true });
  }

  const adminIds = Array.from(new Set((logs || []).map((l) => l.admin_id).filter(Boolean)));
  const adminMap = new Map();
  if (adminIds.length > 0) {
    const { data: profs } = await service
      .from("profiles")
      .select("id, full_name, username, email")
      .in("id", adminIds);
    for (const p of profs || []) adminMap.set(p.id, p);
  }

  return NextResponse.json({
    ok: true,
    logs: (logs || []).map((l) => ({
      ...l,
      admin: l.admin_id ? adminMap.get(l.admin_id) || null : null,
    })),
  });
}
