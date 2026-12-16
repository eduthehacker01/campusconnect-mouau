import { NextResponse } from "next/server";
import { ADMIN_ROLES, requireAdminRole } from "@/lib/server/adminAuth";
import { CONTENT_REGISTRY } from "@admin/constants/contentRegistry";
import { logAdminAction, notifyPlatformUser } from "@admin/server/auditAndAlerts";

const MOD_AND_SUPER = [ADMIN_ROLES.SUPER_ADMIN, ADMIN_ROLES.MODERATOR];

export async function GET(request) {
  const auth = await requireAdminRole(request, MOD_AND_SUPER);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { service } = auth;
  const { data: logs, error } = await service
    .from("content_moderation_archive")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) {
    return NextResponse.json({ ok: true, entries: [], migrationPending: true });
  }

  return NextResponse.json({ ok: true, entries: logs || [] });
}

export async function PATCH(request) {
  const auth = await requireAdminRole(request, MOD_AND_SUPER);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { user: adminUser, role: adminRole, service } = auth;
  const body = await request.json().catch(() => null);
  const archiveId = String(body?.archiveId || "").trim();
  const targetTable = String(body?.targetTable || "").trim();
  const targetId = String(body?.targetId || "").trim();
  const reason = String(body?.reason || "Restored after review").trim().slice(0, 300);

  const spec = Object.values(CONTENT_REGISTRY).find((s) => s.table === targetTable || s.key === targetTable);
  if (!spec || !targetId) {
    return NextResponse.json({ error: "Invalid archive item reference." }, { status: 400 });
  }

  const { data: row } = await service
    .from(spec.table)
    .select("*")
    .eq(spec.pk, targetId)
    .maybeSingle();

  if (!row) {
    return NextResponse.json(
      { error: "Original content record no longer exists (it was permanently deleted)." },
      { status: 404 }
    );
  }

  const updatePatch = { [spec.statusCol]: spec.activeValue };
  if (spec.statusCol === "moderation_status" || spec.table === "events") {
    updatePatch.archived_at = null;
    updatePatch.archived_reason = null;
    updatePatch.archived_by = null;
  }

  const { error: updErr } = await service.from(spec.table).update(updatePatch).eq(spec.pk, targetId);
  if (updErr) {
    return NextResponse.json({ error: updErr.message || "Could not restore item." }, { status: 400 });
  }

  const nowIso = new Date().toISOString();
  if (archiveId) {
    await service
      .from("content_moderation_archive")
      .update({ restored_at: nowIso, restored_by: adminUser.id })
      .eq("id", archiveId);
  }

  const ownerId = row[spec.ownerCol] || null;
  await Promise.all([
    logAdminAction(service, {
      adminId: adminUser.id,
      adminRole,
      action: "archive_item_restored",
      targetType: spec.table,
      targetId,
      reason,
    }),
    ownerId &&
      notifyPlatformUser(service, {
        userId: ownerId,
        type: "content_restored",
        title: `Your ${spec.label.replace(/s$/, "")} has been restored`,
        body: reason,
        href: spec.buildHref(row),
      }),
  ]);

  return NextResponse.json({ ok: true, message: "Content restored successfully." });
}
