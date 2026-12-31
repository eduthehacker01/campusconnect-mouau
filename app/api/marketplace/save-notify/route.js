import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/server/adminAuth";
import { getServiceClient } from "@/lib/server/datingPayments";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { broadcastServerNotifications } from "@/lib/server/realtimeBroadcast";

export const dynamic = "force-dynamic";

const SAVEABLE_TYPE_CONFIG = {
  product: {
    table: "marketplace_listings",
    ownerCol: "seller_id",
    titleCol: "title",
    noun: "listing",
    hrefPrefix: "/marketplace",
  },
  job: {
    table: "jobs",
    ownerCol: "employer_id",
    titleCol: "title",
    noun: "job post",
    hrefPrefix: "/jobs",
  },
  service: {
    table: "services",
    ownerCol: "provider_id",
    titleCol: "title",
    noun: "service",
    hrefPrefix: "/services",
  },
  accommodation: {
    table: "accommodations",
    ownerCol: "lister_id",
    titleCol: "title",
    noun: "accommodation listing",
    hrefPrefix: "/accommodation",
  },
  business: {
    table: "businesses",
    ownerCol: "owner_id",
    titleCol: "name",
    noun: "business listing",
    hrefPrefix: "/food-and-businesses",
  },
  opportunity: {
    table: "opportunities",
    ownerCol: "poster_id",
    titleCol: "title",
    noun: "opportunity",
    hrefPrefix: "/opportunities",
  },
  "lost-and-found": {
    table: "lost_and_found_items",
    ownerCol: "reporter_id",
    titleCol: "title",
    noun: "Lost & Found post",
    hrefPrefix: "/lost-and-found",
  },
  event: {
    table: "events",
    ownerCol: "organiser_id",
    titleCol: "title",
    noun: "event",
    hrefPrefix: "/events",
  },
  article: {
    table: "blog_articles",
    ownerCol: "author_id",
    titleCol: "title",
    noun: "article",
    hrefPrefix: "/bloggers/articles",
  },
};

function normalizeItemType(rawType) {
  const clean = String(rawType || "product")
    .trim()
    .toLowerCase();
  if (clean === "lost_and_found") return "lost-and-found";
  if (clean === "blog") return "article";
  return clean;
}

async function findSaveableItemBySlug(service, config, slug) {
  const cleanSlug = String(slug || "").trim();
  if (!config || !cleanSlug) return null;
  const selectCols = `id, slug, ${config.titleCol}, ${config.ownerCol}`;
  const clients = [service, getSupabaseServerClient()].filter(Boolean);
  for (const client of clients) {
    try {
      const { data, error } = await client
        .from(config.table)
        .select(selectCols)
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

  const { searchParams } = new URL(request.url);
  const itemType = normalizeItemType(searchParams.get("type") || "product");
  const config = SAVEABLE_TYPE_CONFIG[itemType] || SAVEABLE_TYPE_CONFIG.product;

  const service = getServiceClient();
  if (!service) {
    return NextResponse.json({ ok: true, bySlug: {} });
  }

  try {
    const { data: myRows } = await service
      .from(config.table)
      .select("slug")
      .eq(config.ownerCol, auth.user.id)
      .limit(200);

    const slugs = Array.from(
      new Set((myRows || []).map((row) => row?.slug).filter(Boolean))
    );
    if (slugs.length === 0) {
      return NextResponse.json({ ok: true, bySlug: {} });
    }

    const typeVariants =
      itemType === "lost-and-found"
        ? ["lost-and-found", "lost_and_found"]
        : [itemType];

    const { data: saves, error: savesErr } = await service
      .from("saved_items")
      .select("user_id, item_slug, created_at")
      .in("item_type", typeVariants)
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

  const itemType = normalizeItemType(body?.itemType || "product");
  const config = SAVEABLE_TYPE_CONFIG[itemType];
  const itemSlug = String(body?.itemSlug || "").trim();
  const fallbackTitle = String(body?.itemTitle || "").trim();
  const rawHref = String(body?.itemHref || "").trim();

  if (!itemSlug || !config) {
    return NextResponse.json({ ok: true, recipientIds: [] });
  }

  const record = await findSaveableItemBySlug(service, config, itemSlug);
  const ownerId = record?.[config.ownerCol]
    ? String(record[config.ownerCol]).trim()
    : "";

  if (!ownerId || ownerId === auth.user.id) {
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

  const cleanTitle = String(
    record?.[config.titleCol] || fallbackTitle || `your ${config.noun}`
  )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90);

  const href = rawHref || `${config.hrefPrefix}/${record?.slug || itemSlug}`;
  const title = `${actorName} saved your ${config.noun}`;
  const notifBody = `"${cleanTitle}" was added to their saved items.`;

  // Avoid duplicate notification spam if the same user toggles Save repeatedly within 10 minutes
  try {
    const tenMinsAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { data: recent } = await service
      .from("notifications")
      .select("id")
      .eq("user_id", ownerId)
      .eq("type", "saved_listing")
      .eq("href", href)
      .eq("title", title)
      .gte("created_at", tenMinsAgo)
      .limit(1);

    if (Array.isArray(recent) && recent.length > 0) {
      return NextResponse.json({
        ok: true,
        deduplicated: true,
        recipientIds: [ownerId],
      });
    }
  } catch {}

  await service.from("notifications").insert({
    user_id: ownerId,
    type: "saved_listing",
    title,
    body: notifBody,
    href,
  });

  await broadcastServerNotifications([ownerId], {
    type: "saved_listing",
    itemType,
    title,
    href,
  });

  return NextResponse.json({ ok: true, recipientIds: [ownerId] });
}
