import { NextResponse } from "next/server";
import { ADMIN_ROLES, requireAdminRole } from "@/lib/server/adminAuth";
import { CONTENT_REGISTRY, MODERATION_REASONS } from "@admin/constants/contentRegistry";
import { logAdminAction, notifyPlatformUser } from "@admin/server/auditAndAlerts";

const MOD_AND_SUPER = [ADMIN_ROLES.SUPER_ADMIN, ADMIN_ROLES.MODERATOR];

async function querySpecItems(service, spec, limit = 60) {
  let res = await service
    .from(spec.table)
    .select(spec.selectCols)
    .order(spec.dateCol, { ascending: false })
    .limit(limit);

  if (res.error && spec.fallbackSelectCols) {
    res = await service
      .from(spec.table)
      .select(spec.fallbackSelectCols)
      .order(spec.dateCol, { ascending: false })
      .limit(limit);
  }
  if (res.error || !Array.isArray(res.data)) return [];

  return res.data.map((row) => {
    const titleRaw = row[spec.titleCol] || (spec.fallbackTitleCol ? row[spec.fallbackTitleCol] : "") || "Untitled";
    const statusVal = row[spec.statusCol] || spec.activeValue;
    return {
      id: row[spec.pk],
      contentType: spec.key,
      contentLabel: spec.label,
      ownerId: row[spec.ownerCol] || null,
      ownerName: row[spec.ownerNameCol] || "Member",
      title: String(titleRaw).slice(0, 160),
      status: statusVal,
      isModeratedOut: [spec.removedValue, spec.archivedValue, "draft", "paused"].includes(statusVal) && statusVal !== spec.activeValue,
      href: spec.buildHref(row),
      createdAt: row[spec.dateCol],
      raw: row,
    };
  });
}

export async function GET(request) {
  const auth = await requireAdminRole(request, MOD_AND_SUPER);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { service } = auth;
  const { searchParams } = new URL(request.url);
  const contentType = (searchParams.get("contentType") || "all").trim();
  const statusFilter = (searchParams.get("status") || "all").trim().toLowerCase();
  const search = (searchParams.get("search") || "").trim().toLowerCase();

  const specs =
    contentType !== "all" && CONTENT_REGISTRY[contentType]
      ? [CONTENT_REGISTRY[contentType]]
      : Object.values(CONTENT_REGISTRY);

  const perTableLimit = specs.length === 1 ? 150 : 25;
  const groups = await Promise.all(specs.map((spec) => querySpecItems(service, spec, perTableLimit)));
  let items = groups
    .flat()
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

  if (search) {
    items = items.filter(
      (i) =>
        i.title.toLowerCase().includes(search) ||
        i.ownerName.toLowerCase().includes(search) ||
        String(i.id).toLowerCase().includes(search)
    );
  }

  if (statusFilter === "active") {
    items = items.filter((i) => !i.isModeratedOut);
  } else if (statusFilter === "moderated") {
    items = items.filter((i) => i.isModeratedOut);
  }

  return NextResponse.json({
    ok: true,
    items,
    reasons: MODERATION_REASONS,
    types: Object.values(CONTENT_REGISTRY).map((s) => ({ key: s.key, label: s.label })),
  });
}

export async function PATCH(request) {
  const auth = await requireAdminRole(request, MOD_AND_SUPER);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { user: adminUser, role: adminRole, service } = auth;
  const body = await request.json().catch(() => null);
  const contentType = String(body?.contentType || "").trim();
  const targetId = String(body?.targetId || "").trim();
  const action = String(body?.action || "").trim();
  const reason = String(body?.reason || "").trim().slice(0, 300);

  const spec = CONTENT_REGISTRY[contentType];
  if (!spec || !targetId) {
    return NextResponse.json({ error: "Invalid content reference." }, { status: 400 });
  }
  if (!["remove", "unpublish", "archive", "restore", "physical_delete"].includes(action)) {
    return NextResponse.json({ error: "Invalid moderation action." }, { status: 400 });
  }
  if (action !== "restore" && !reason) {
    return NextResponse.json({ error: "Select or enter a moderation reason." }, { status: 400 });
  }

  if (action === "physical_delete" && adminRole !== ADMIN_ROLES.SUPER_ADMIN) {
    return NextResponse.json(
      { error: "Only Super Admins may permanently delete content records." },
      { status: 403 }
    );
  }

  const { data: existing, error: fetchErr } = await service
    .from(spec.table)
    .select("*")
    .eq(spec.pk, targetId)
    .maybeSingle();

  if (fetchErr || !existing) {
    return NextResponse.json({ error: "Content record not found." }, { status: 404 });
  }

  const ownerId = existing[spec.ownerCol] || null;
  const titlePreview = String(
    existing[spec.titleCol] || (spec.fallbackTitleCol ? existing[spec.fallbackTitleCol] : "") || spec.label
  ).slice(0, 180);
  const prevStatus = existing[spec.statusCol] || spec.activeValue;

  if (action === "physical_delete") {
    await service.from("content_moderation_archive").insert({
      target_table: spec.table,
      target_id: targetId,
      owner_id: ownerId,
      title_preview: titlePreview,
      original_status: String(prevStatus),
      moderation_action: "removed",
      reason: `${reason} (Permanent delete)`,
      moderator_id: adminUser.id,
      moderator_role: adminRole,
      snapshot: existing,
    });

    const { error: delErr } = await service.from(spec.table).delete().eq(spec.pk, targetId);
    if (delErr) {
      return NextResponse.json({ error: delErr.message || "Could not delete item." }, { status: 400 });
    }
    await logAdminAction(service, {
      adminId: adminUser.id,
      adminRole,
      action: `content_deleted_${spec.table}`,
      targetType: spec.table,
      targetId,
      reason,
      metadata: { titlePreview, ownerId },
    });
    return NextResponse.json({ ok: true, message: `${spec.label} record permanently deleted.` });
  }

  const nextStatus =
    action === "remove"
      ? spec.removedValue
      : action === "unpublish"
      ? spec.unpublishedValue
      : action === "archive"
      ? spec.archivedValue
      : spec.activeValue;

  const updatePatch = { [spec.statusCol]: nextStatus };
  if (spec.statusCol === "moderation_status") {
    updatePatch.archived_at = action === "restore" ? null : new Date().toISOString();
    updatePatch.archived_reason = action === "restore" ? null : reason;
    updatePatch.archived_by = action === "restore" ? null : adminUser.id;
  } else if (spec.table === "events") {
    updatePatch.archived_at = action === "restore" ? null : new Date().toISOString();
    updatePatch.archived_reason = action === "restore" ? null : reason;
    updatePatch.archived_by = action === "restore" ? null : adminUser.id;
  }

  let updRes = await service.from(spec.table).update(updatePatch).eq(spec.pk, targetId).select("*").maybeSingle();

  // Safe fallback if migration 053 hasn't added removed/moderation_status yet
  if (updRes.error && spec.statusCol === "status") {
    const safeStatus = action === "restore" ? spec.activeValue : spec.archivedValue === "archived" ? "archived" : "draft";
    updRes = await service.from(spec.table).update({ status: safeStatus }).eq(spec.pk, targetId).select("*").maybeSingle();
  }

  if (updRes.error) {
    return NextResponse.json({ error: updRes.error.message || "Moderation update failed." }, { status: 400 });
  }

  // Record reversible archive entry & audit trail
  const archiveAction = action === "remove" ? "removed" : action === "unpublish" ? "unpublished" : action === "archive" ? "archived" : "restored";
  await Promise.all([
    service
      .from("content_moderation_archive")
      .insert({
        target_table: spec.table,
        target_id: targetId,
        owner_id: ownerId,
        title_preview: titlePreview,
        original_status: String(prevStatus),
        moderation_action: archiveAction,
        reason: reason || "Restored by administrator",
        moderator_id: adminUser.id,
        moderator_role: adminRole,
        snapshot: existing,
        ...(action === "restore" ? { restored_at: new Date().toISOString(), restored_by: adminUser.id } : {}),
      }),
    logAdminAction(service, {
      adminId: adminUser.id,
      adminRole,
      action: `content_${archiveAction}`,
      targetType: spec.table,
      targetId,
      reason: reason || "Restored",
      metadata: { titlePreview, prevStatus, nextStatus },
    }),
    ownerId &&
      notifyPlatformUser(service, {
        userId: ownerId,
        type: "content_moderation",
        title:
          action === "restore"
            ? `Your ${spec.label.replace(/s$/, "")} was restored`
            : `Moderation notice on your ${spec.label.replace(/s$/, "")}`,
        body:
          action === "restore"
            ? `"${titlePreview}" is visible again.`
            : `"${titlePreview}" was ${archiveAction} (${reason}). You can submit an appeal in Account Settings.`,
        href: "/dashboard/account",
      }),
  ]);

  return NextResponse.json({ ok: true, item: updRes.data });
}
