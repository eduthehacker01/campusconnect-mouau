import { NextResponse } from "next/server";
import { ADMIN_ROLES, requireAdminRole } from "@/lib/server/adminAuth";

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

  const { role, service } = auth;
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim().slice(0, 120);
  if (!q || q.length < 2) {
    return NextResponse.json({ ok: true, results: [] });
  }

  const safe = q.replace(/[%_,]/g, "");
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(q);
  const canModerate = role === ADMIN_ROLES.SUPER_ADMIN || role === ADMIN_ROLES.MODERATOR;

  const queries = [
    // Users (by name, username, email, or UUID)
    (isUuid
      ? service
          .from("profiles")
          .select("id, full_name, username, email, account_status, kyc_status, admin_role")
          .eq("id", q)
      : service
          .from("profiles")
          .select("id, full_name, username, email, account_status, kyc_status, admin_role")
          .or(`full_name.ilike.%${safe}%,username.ilike.%${safe}%,email.ilike.%${safe}%`)
          .limit(12)),

    // Reports
    (isUuid
      ? service.from("reports").select("id, target_type, target_id, target_title, reason, status, created_at").eq("id", q)
      : service
          .from("reports")
          .select("id, target_type, target_id, target_title, reason, status, created_at")
          .or(`target_title.ilike.%${safe}%,reason.ilike.%${safe}%,target_id.ilike.%${safe}%`)
          .limit(10)),

    // Posts, Events, Communities, Ads, Businesses, Listings
    service.from("community_posts").select("id, title, content, community_slug, author_name, created_at").or(`title.ilike.%${safe}%,content.ilike.%${safe}%`).limit(8),
    service.from("events").select("id, slug, title, organiser_name, venue, status, starts_at").ilike("title", `%${safe}%`).limit(8),
    service.from("communities").select("id, slug, name, category, admin_name").ilike("name", `%${safe}%`).limit(8),
    service.from("businesses").select("id, slug, name, business_type, status").ilike("name", `%${safe}%`).limit(8),
    service.from("marketplace_listings").select("id, slug, title, seller_name, price_ngn, status").ilike("title", `%${safe}%`).limit(8),
    canModerate
      ? service.from("advertisements").select("id, title, advertiser_name, format, status").or(`title.ilike.%${safe}%,advertiser_name.ilike.%${safe}%`).limit(8)
      : Promise.resolve({ data: [] }),
  ];

  const [usersRes, reportsRes, postsRes, eventsRes, commsRes, bizRes, marketRes, adsRes] =
    await Promise.all(queries);

  const results = [];

  for (const u of usersRes.data || []) {
    results.push({
      group: "Users",
      id: u.id,
      title: u.full_name || "MOUAU Member",
      subtitle: `${u.username ? `@${u.username} · ` : ""}${u.email || u.id} · ${u.account_status || "active"}`,
      href: `/admin-portal/users?search=${encodeURIComponent(u.username || u.email || u.full_name || u.id)}`,
    });
  }
  for (const r of reportsRes.data || []) {
    results.push({
      group: "Reports",
      id: r.id,
      title: r.target_title || `${r.target_type} report`,
      subtitle: `${r.reason} · Status: ${r.status}`,
      href: `/admin-portal/reports`,
    });
  }
  for (const e of eventsRes.data || []) {
    results.push({
      group: "Events",
      id: e.id,
      title: e.title,
      subtitle: `${e.organiser_name} · ${e.venue} · ${e.status}`,
      href: canModerate ? `/admin-portal/events` : `/events/${e.slug}`,
    });
  }
  for (const c of commsRes.data || []) {
    results.push({
      group: "Communities",
      id: c.id,
      title: c.name,
      subtitle: `${c.category} · ${c.admin_name}`,
      href: canModerate ? `/admin-portal/communities` : `/communities/${c.slug}`,
    });
  }
  for (const p of postsRes.data || []) {
    results.push({
      group: "Community Posts",
      id: p.id,
      title: p.title || String(p.content || "").slice(0, 70),
      subtitle: `By ${p.author_name}`,
      href: canModerate ? `/admin-portal/content` : `/communities/${p.community_slug || ""}`,
    });
  }
  for (const b of bizRes.data || []) {
    results.push({
      group: "Food & Businesses",
      id: b.id,
      title: b.name,
      subtitle: `${b.business_type} · ${b.status}`,
      href: canModerate ? `/admin-portal/businesses` : `/food-and-businesses/${b.slug}`,
    });
  }
  for (const m of marketRes.data || []) {
    results.push({
      group: "Marketplace Listings",
      id: m.id,
      title: m.title,
      subtitle: `${m.seller_name} · ₦${Number(m.price_ngn || 0).toLocaleString()} · ${m.status}`,
      href: canModerate ? `/admin-portal/marketplace` : `/marketplace/${m.slug}`,
    });
  }
  for (const a of adsRes.data || []) {
    results.push({
      group: "Advertisements",
      id: a.id,
      title: a.title,
      subtitle: `${a.advertiser_name} · ${a.format} · ${a.status}`,
      href: `/admin-portal/ads`,
    });
  }

  return NextResponse.json({ ok: true, results });
}
