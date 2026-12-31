import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/server/adminAuth";
import { getServiceClient } from "@/lib/server/datingPayments";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { broadcastServerNotifications } from "@/lib/server/realtimeBroadcast";

export const dynamic = "force-dynamic";

async function findMarketplaceListingBySlug(service, slug) {
  const cleanSlug = String(slug || "").trim();
  if (!cleanSlug) return null;
  const clients = [service, getSupabaseServerClient()].filter(Boolean);
  for (const client of clients) {
    try {
      const { data, error } = await client
        .from("marketplace_listings")
        .select("id, slug, title, seller_id")
        .eq("slug", cleanSlug)
        .maybeSingle();
      if (!error && data) return data;
    } catch {}
  }
  return null;
}

export async function GET(request) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const service = getServiceClient();
  if (!service) {
    return NextResponse.json({ ok: true, bySlug: {} });
  }

  try {
    const { data: myListings } = await service
      .from("marketplace_listings")
      .select("slug")
      .eq("seller_id", auth.user.id)
      .limit(200);

    const slugs = Array.from(
      new Set((myListings || []).map((l) => l?.slug).filter(Boolean))
    );
    if (slugs.length === 0) {
      return NextResponse.json({ ok: true, bySlug: {} });
    }

    const { data: saves, error: savesErr } = await service
      .from("saved_items")
      .select("user_id, item_slug, created_at")
      .eq("item_type", "product")
      .in("item_slug", slugs)
      .neq("user_id", auth.user.id)
      .order("created_at", { ascending: false })
      .limit(400);

    if (savesErr || !Array.isArray(saves) || saves.length === 0) {
      return NextResponse.json({ ok: true, bySlug: {} });
    }

    const saverIds = Array.from(
      new Set(saves.map((s) => s.user_id).filter(Boolean))
    );
    const profMap = new Map();
    if (saverIds.length > 0) {
      const { data: profs } = await service
        .from("profiles")
        .select("id, full_name, username")
        .in("id", saverIds);
      for (const p of profs || []) {
        profMap.set(p.id, p);
      }
    }

    const bySlug = {};
    for (const row of saves) {
      if (!row?.item_slug || !row?.user_id) continue;
      const prof = profMap.get(row.user_id);
      const name =
        prof?.full_name?.trim() ||
        (prof?.username ? `@${prof.username}` : "MOUAU Member");
      if (!bySlug[row.item_slug]) bySlug[row.item_slug] = [];
      if (!bySlug[row.item_slug].some((entry) => entry.user_id === row.user_id)) {
        bySlug[row.item_slug].push({
          user_id: row.user_id,
          name,
          username: prof?.username || null,
          saved_at: row.created_at || null,
        });
      }
    }

    return NextResponse.json({ ok: true, bySlug });
  } catch {
    return NextResponse.json({ ok: true, bySlug: {} });
  }
}

export async function POST(request) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const service = getServiceClient();
  if (!service) {
    return NextResponse.json({ ok: true, skipped: true, recipientIds: [] });
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const itemSlug = String(body?.itemSlug || "").trim();
  const fallbackTitle = String(body?.itemTitle || "").trim();
  if (!itemSlug) {
    return NextResponse.json({ error: "Missing listing slug." }, { status: 400 });
  }

  const listing = await findMarketplaceListingBySlug(service, itemSlug);
  const sellerId = listing?.seller_id ? String(listing.seller_id).trim() : "";
  if (!sellerId || sellerId === auth.user.id) {
    return NextResponse.json({ ok: true, recipientIds: [] });
  }

  const { data: actor } = await service
    .from("profiles")
    .select("full_name, username")
    .eq("id", auth.user.id)
    .maybeSingle();

  const actorName =
    actor?.full_name?.trim() ||
    (actor?.username ? `@${actor.username}` : null) ||
    auth.user.user_metadata?.full_name?.trim() ||
    "Someone";

  const productTitle = String(listing?.title || fallbackTitle || "your product")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90);
  const href = `/marketplace/${listing?.slug || itemSlug}`;
  const title = `${actorName} saved your listing`;
  const notifBody = `"${productTitle}" was added to their saved items.`;

  // Avoid duplicate notification spam if the same user toggles Save repeatedly within 10 minutes
  try {
    const tenMinsAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { data: recent } = await service
      .from("notifications")
      .select("id")
      .eq("user_id", sellerId)
      .eq("type", "saved_listing")
      .eq("href", href)
      .eq("title", title)
      .gte("created_at", tenMinsAgo)
      .limit(1);

    if (Array.isArray(recent) && recent.length > 0) {
      return NextResponse.json({
        ok: true,
        deduplicated: true,
        recipientIds: [sellerId],
      });
    }
  } catch {}

  await service.from("notifications").insert({
    user_id: sellerId,
    type: "saved_listing",
    title,
    body: notifBody,
    href,
  });

  await broadcastServerNotifications([sellerId], {
    type: "saved_listing",
    title,
    href,
  });

  return NextResponse.json({ ok: true, recipientIds: [sellerId] });
}
