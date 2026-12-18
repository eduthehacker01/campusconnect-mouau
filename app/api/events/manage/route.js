import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAuthenticatedUser } from "@/lib/server/adminAuth";
import { getServiceClient } from "@/lib/server/datingPayments";

export const dynamic = "force-dynamic";

const DETAIL_041_COLUMNS = [
  "ends_at",
  "directions",
  "registration_instructions",
  "registration_url",
];

const OPTIONAL_EVENT_COLUMNS = new Set([
  "media_urls",
  ...DETAIL_041_COLUMNS,
]);

async function runEventDbFallback(runQuery, initialPayload) {
  let payload = { ...initialPayload };
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const res = await runQuery(payload);
    if (!res.error) return res;
    const msg = String(res.error.message || "");
    const match =
      msg.match(/Could not find the ['"]([a-z0-9_]+)['"] column/i) ||
      msg.match(/column ['"]([a-z0-9_]+)['"]/i);
    const missingCol = match?.[1];

    if (missingCol && DETAIL_041_COLUMNS.includes(missingCol)) {
      const next = { ...payload };
      let removed = false;
      for (const col of DETAIL_041_COLUMNS) {
        if (Object.prototype.hasOwnProperty.call(next, col)) {
          delete next[col];
          removed = true;
        }
      }
      if (removed) {
        payload = next;
        continue;
      }
    }

    if (
      missingCol &&
      OPTIONAL_EVENT_COLUMNS.has(missingCol) &&
      Object.prototype.hasOwnProperty.call(payload, missingCol)
    ) {
      const next = { ...payload };
      delete next[missingCol];
      payload = next;
      continue;
    }

    if (res.error.code === "PGRST204" || /schema cache/i.test(msg)) {
      const next = { ...payload };
      let removedAny = false;
      for (const col of OPTIONAL_EVENT_COLUMNS) {
        if (Object.prototype.hasOwnProperty.call(next, col)) {
          delete next[col];
          removedAny = true;
        }
      }
      if (removedAny) {
        payload = next;
        continue;
      }
    }

    return res;
  }
  return runQuery(payload);
}

export async function POST(request) {
  const service = getServiceClient();
  if (!service) {
    return NextResponse.json(
      { error: "Server event service is not configured." },
      { status: 503 }
    );
  }

  const auth = await requireAuthenticatedUser(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const caller = auth.user;

  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const action = String(body.action || "").trim();
  const eventId = String(body.eventId || "").trim();

  if (!["publish", "update", "cancel", "delete"].includes(action)) {
    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  }

  if (action === "publish") {
    const payload = body.payload;
    if (!payload || typeof payload !== "object") {
      return NextResponse.json({ error: "Missing event details." }, { status: 400 });
    }
    const safeInsert = {
      ...payload,
      organiser_id: caller.id,
      status: "published",
    };

    const { data, error } = await runEventDbFallback(
      (p) => service.from("events").insert(p).select("*").single(),
      safeInsert
    );

    if (error) {
      return NextResponse.json(
        { error: error.message || "Could not publish event." },
        { status: 400 }
      );
    }

    for (const p of ["/", "/events"]) {
      try {
        revalidatePath(p);
      } catch {}
    }

    return NextResponse.json({ ok: true, item: data });
  }

  if (!eventId) {
    return NextResponse.json({ error: "Missing event ID." }, { status: 400 });
  }

  const { data: existing, error: fetchErr } = await service
    .from("events")
    .select("id, slug, organiser_id, status")
    .eq("id", eventId)
    .maybeSingle();

  if (fetchErr || !existing) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  if (existing.organiser_id !== caller.id) {
    return NextResponse.json(
      { error: "You can only manage your own events." },
      { status: 403 }
    );
  }

  if (action === "update") {
    const payload = body.payload;
    if (!payload || typeof payload !== "object") {
      return NextResponse.json({ error: "Missing event updates." }, { status: 400 });
    }

    // Never let client overwrite ownership or protected counter columns
    const safeUpdate = { ...payload };
    delete safeUpdate.id;
    delete safeUpdate.organiser_id;
    delete safeUpdate.slug;
    delete safeUpdate.interested_count;
    delete safeUpdate.going_count;
    delete safeUpdate.created_at;

    const { data, error } = await runEventDbFallback(
      (p) =>
        service
          .from("events")
          .update(p)
          .eq("id", eventId)
          .eq("organiser_id", caller.id)
          .select("*")
          .single(),
      safeUpdate
    );

    if (error) {
      return NextResponse.json(
        { error: error.message || "Could not save event changes." },
        { status: 400 }
      );
    }

    for (const p of ["/", "/events", `/events/${existing.slug}`]) {
      try {
        revalidatePath(p);
      } catch {}
    }

    return NextResponse.json({ ok: true, item: data });
  }

  if (action === "cancel") {
    const { error } = await service
      .from("events")
      .update({ status: "cancelled" })
      .eq("id", eventId)
      .eq("organiser_id", caller.id)
      .eq("status", "published");

    if (error) {
      return NextResponse.json(
        { error: error.message || "Could not cancel event." },
        { status: 400 }
      );
    }

    for (const p of ["/", "/events", `/events/${existing.slug}`]) {
      try {
        revalidatePath(p);
      } catch {}
    }

    return NextResponse.json({ ok: true });
  }

  // action === "delete"
  const { error } = await service
    .from("events")
    .delete()
    .eq("id", eventId)
    .eq("organiser_id", caller.id);

  if (error) {
    return NextResponse.json(
      { error: error.message || "Could not delete event." },
      { status: 400 }
    );
  }

  for (const p of ["/", "/events"]) {
    try {
      revalidatePath(p);
    } catch {}
  }

  return NextResponse.json({ ok: true });
}
