import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function POST(req) {
  try {
    const body = await req.json();
    const { eventSlug, rsvpUserId, rsvpStatus } = body || {};
    if (!eventSlug || !rsvpUserId || !["going", "interested"].includes(rsvpStatus)) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    const admin = getAdminClient();
    if (!admin) return NextResponse.json({ ok: false, skipped: true });

    const { data: ev } = await admin
      .from("events")
      .select("organiser_id, title")
      .eq("slug", eventSlug)
      .maybeSingle();

    if (!ev?.organiser_id || ev.organiser_id === rsvpUserId) {
      return NextResponse.json({ ok: true, skipped: true });
    }

    const { data: actor } = await admin
      .from("profiles")
      .select("full_name, username")
      .eq("id", rsvpUserId)
      .maybeSingle();

    const actorName =
      actor?.full_name?.trim() ||
      (actor?.username ? `@${actor.username}` : "Someone");
    const verb = rsvpStatus === "going" ? "is going to" : "is interested in";

    await admin.from("notifications").insert({
      user_id: ev.organiser_id,
      type: "event_rsvp",
      title: `${actorName} ${verb} ${ev.title || "your event"}`,
      body: "Tap to view your event details and attendees.",
      href: `/events/${eventSlug}`,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
