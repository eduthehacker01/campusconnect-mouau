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
  const scope = (searchParams.get("scope") || "all").toLowerCase();
  const search = (searchParams.get("search") || "").trim().toLowerCase();

  const [eventsRes, rsvpsRes, reportsRes, passesRes] = await Promise.all([
    service.from("events").select("*").order("starts_at", { ascending: false }).limit(300),
    service.from("event_rsvps").select("event_slug, status"),
    service.from("reports").select("target_id, status").eq("target_type", "event"),
    service.from("listing_passes").select("user_id, amount_ngn, reference, created_at").eq("listing_type", "event"),
  ]);

  const rsvpCounts = new Map();
  for (const r of rsvpsRes.data || []) {
    if (!r.event_slug) continue;
    const prev = rsvpCounts.get(r.event_slug) || { going: 0, interested: 0 };
    if (r.status === "going") prev.going += 1;
    else if (r.status === "interested") prev.interested += 1;
    rsvpCounts.set(r.event_slug, prev);
  }

  const reportCounts = new Map();
  for (const rep of reportsRes.data || []) {
    if (["rejected", "dismissed"].includes(String(rep.status || "").toLowerCase())) continue;
    reportCounts.set(rep.target_id, (reportCounts.get(rep.target_id) || 0) + 1);
  }

  const passesByUser = new Map();
  for (const p of passesRes.data || []) {
    if (!p.user_id) continue;
    passesByUser.set(p.user_id, (passesByUser.get(p.user_id) || 0) + 1);
  }

  const nowMs = Date.now();
  const allEvents = (eventsRes.data || []).map((ev) => {
    const startMs = ev.starts_at ? new Date(ev.starts_at).getTime() : 0;
    const isPast = ev.status === "past" || (startMs > 0 && startMs < nowMs);
    const liveRsvp = rsvpCounts.get(ev.slug) || { going: ev.going_count || 0, interested: ev.interested_count || 0 };
    const reps = (reportCounts.get(ev.id) || 0) + (ev.slug ? reportCounts.get(ev.slug) || 0 : 0);
    return {
      ...ev,
      isPast,
      liveGoingCount: Math.max(ev.going_count || 0, liveRsvp.going),
      liveInterestedCount: Math.max(ev.interested_count || 0, liveRsvp.interested),
      reportCount: reps,
      organiserPassesCount: ev.organiser_id ? passesByUser.get(ev.organiser_id) || 0 : 0,
    };
  });

  const filtered = allEvents.filter((ev) => {
    if (scope === "upcoming" && (ev.isPast || ["archived", "removed", "cancelled"].includes(ev.status))) return false;
    if (scope === "past" && !ev.isPast) return false;
    if (scope === "archived" && !["archived", "removed"].includes(ev.status)) return false;
    if (scope === "cancelled" && ev.status !== "cancelled") return false;
    if (scope === "reported" && ev.reportCount === 0) return false;
    if (search) {
      const hay = `${ev.title} ${ev.organiser_name} ${ev.venue} ${ev.category} ${ev.campus_location}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  return NextResponse.json({
    ok: true,
    events: filtered,
    summary: {
      total: allEvents.length,
      upcoming: allEvents.filter((e) => !e.isPast && e.status === "published").length,
      past: allEvents.filter((e) => e.isPast).length,
      cancelled: allEvents.filter((e) => e.status === "cancelled").length,
      archived: allEvents.filter((e) => ["archived", "removed"].includes(e.status)).length,
      reported: allEvents.filter((e) => e.reportCount > 0).length,
    },
  });
}

export async function PATCH(request) {
  const auth = await requireAdminRole(request, MOD_AND_SUPER);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { user: adminUser, role: adminRole, service } = auth;
  const body = await request.json().catch(() => null);
  const eventId = String(body?.eventId || "").trim();
  const action = String(body?.action || "").trim();
  const reason = String(body?.reason || "").trim().slice(0, 300);

  if (!eventId || !["edit", "cancel", "archive", "remove", "restore", "delete_permanent"].includes(action)) {
    return NextResponse.json({ error: "Invalid event administration action." }, { status: 400 });
  }

  const { data: existing, error: findErr } = await service
    .from("events")
    .select("*")
    .eq("id", eventId)
    .maybeSingle();

  if (findErr || !existing) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  if (action === "delete_permanent") {
    if (adminRole !== ADMIN_ROLES.SUPER_ADMIN) {
      return NextResponse.json(
        { error: "Only Super Admins may permanently delete events." },
        { status: 403 }
      );
    }
    if (!reason || reason.length < 3) {
      return NextResponse.json({ error: "Enter a reason before permanently deleting an event." }, { status: 400 });
    }

    // Preserve RSVP attendance (linked by event_slug without FK cascade), payment records (listing_passes),
    // and full snapshot in content_moderation_archive before deleting row cleanly.
    await service.from("content_moderation_archive").insert({
      target_table: "events",
      target_id: eventId,
      owner_id: existing.organiser_id || null,
      title_preview: existing.title,
      original_status: existing.status,
      moderation_action: "removed",
      reason: `Event permanently deleted: ${reason}`,
      moderator_id: adminUser.id,
      moderator_role: adminRole,
      snapshot: existing,
    });

    const { error: delErr } = await service.from("events").delete().eq("id", eventId);
    if (delErr) {
      return NextResponse.json({ error: delErr.message || "Could not delete event." }, { status: 400 });
    }

    await logAdminAction(service, {
      adminId: adminUser.id,
      adminRole,
      action: "event_permanently_deleted",
      targetType: "events",
      targetId: eventId,
      reason,
      metadata: {
        title: existing.title,
        slug: existing.slug,
        rsvpAndPaymentRecordsPreserved: true,
      },
    });

    return NextResponse.json({
      ok: true,
      message: "Event deleted while preserving attendance, RSVP, payment, and audit records.",
    });
  }

  if (action === "edit") {
    const patch = {};
    const fields = ["title", "category", "venue", "campus_location", "entry_fee", "date_label", "description"];
    for (const f of fields) {
      if (body?.[f] !== undefined) patch[f] = String(body[f]).trim();
    }
    if (body?.starts_at) {
      const parsed = new Date(body.starts_at);
      if (!Number.isNaN(parsed.getTime())) patch.starts_at = parsed.toISOString();
    }
    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: "No event updates supplied." }, { status: 400 });
    }
    const { data: updated, error } = await service.from("events").update(patch).eq("id", eventId).select("*").single();
    if (error) {
      return NextResponse.json({ error: error.message || "Could not update event." }, { status: 400 });
    }
    await logAdminAction(service, {
      adminId: adminUser.id,
      adminRole,
      action: "event_edited",
      targetType: "events",
      targetId: eventId,
      reason: reason || "Event details updated by administrator",
      metadata: { updatedFields: Object.keys(patch) },
    });
    return NextResponse.json({ ok: true, event: updated });
  }

  const statusMap = {
    cancel: "cancelled",
    archive: "archived",
    remove: "removed",
    restore: "published",
  };
  const nextStatus = statusMap[action];
  const patch = {
    status: nextStatus,
    archived_at: action === "restore" ? null : action === "archive" || action === "remove" ? new Date().toISOString() : existing.archived_at,
    archived_reason: action === "restore" ? null : reason || existing.archived_reason,
    archived_by: action === "restore" ? null : adminUser.id,
  };

  let updRes = await service.from("events").update(patch).eq("id", eventId).select("*").single();
  // Safe fallback if migration 053 hasn't expanded status check yet
  if (updRes.error) {
    const fbStatus = action === "restore" ? "published" : action === "cancel" ? "cancelled" : "past";
    updRes = await service.from("events").update({ status: fbStatus }).eq("id", eventId).select("*").single();
  }

  if (updRes.error) {
    return NextResponse.json({ error: updRes.error.message || "Could not update event status." }, { status: 400 });
  }

  await Promise.all([
    service.from("content_moderation_archive").insert({
      target_table: "events",
      target_id: eventId,
      owner_id: existing.organiser_id || null,
      title_preview: existing.title,
      original_status: existing.status,
      moderation_action: action === "restore" ? "restored" : action === "archive" ? "archived" : "removed",
      reason: reason || `Event ${action}`,
      moderator_id: adminUser.id,
      moderator_role: adminRole,
      snapshot: existing,
    }),
    logAdminAction(service, {
      adminId: adminUser.id,
      adminRole,
      action: `event_${action}`,
      targetType: "events",
      targetId: eventId,
      reason: reason || `Event ${action}`,
    }),
    existing.organiser_id &&
      notifyPlatformUser(service, {
        userId: existing.organiser_id,
        type: "event_moderation",
        title: `Event update: ${existing.title}`,
        body: reason ? `Status changed to ${nextStatus}: ${reason}` : `Your event status was updated to ${nextStatus}.`,
        href: "/dashboard/events",
      }),
  ]);

  return NextResponse.json({ ok: true, event: updRes.data });
}
