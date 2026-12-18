import { NextResponse } from "next/server";
import { ADMIN_ROLES, requireAdminRole } from "@/lib/server/adminAuth";
import { ADMIN_NAV_GROUPS, hasAdminPermission } from "@admin/constants/roles";

const ALL_ADMIN_ROLES = [
  ADMIN_ROLES.SUPER_ADMIN,
  ADMIN_ROLES.MODERATOR,
  ADMIN_ROLES.SUPPORT_ADMIN,
];

async function safeQuery(promise, fallbackData = []) {
  try {
    const res = await promise;
    if (!res || res.error) return fallbackData;
    return Array.isArray(res.data) ? res.data : fallbackData;
  } catch {
    return fallbackData;
  }
}

export async function GET(request) {
  const auth = await requireAdminRole(request, ALL_ADMIN_ROLES);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { user, role, service } = auth;
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim().slice(0, 120);
  if (!q || q.length < 2) {
    return NextResponse.json({ ok: true, results: [] });
  }

  const safe = q.replace(/[%_,()*\\]/g, " ").replace(/\s+/g, " ").trim();
  if (!safe && !/^[0-9a-f-]{8,}$/i.test(q)) {
    return NextResponse.json({ ok: true, results: [] });
  }

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(q);
  const canModerate = role === ADMIN_ROLES.SUPER_ADMIN || role === ADMIN_ROLES.MODERATOR;
  const qLower = q.toLowerCase();
  const pattern = `%${safe}%`;

  // 1. Users first so matchedUserIds can also enrich verification/reports/appeals matches
  let users = await safeQuery(
    isUuid
      ? service
          .from("profiles")
          .select(
            "id, full_name, username, email, account_status, kyc_status, admin_role, department, matric_number, account_category"
          )
          .eq("id", q)
      : service
          .from("profiles")
          .select(
            "id, full_name, username, email, account_status, kyc_status, admin_role, department, matric_number, account_category"
          )
          .or(
            `full_name.ilike.${pattern},username.ilike.${pattern},email.ilike.${pattern},department.ilike.${pattern},matric_number.ilike.${pattern},account_category.ilike.${pattern}`
          )
          .limit(15)
  );

  // Fallback if optional columns (department/matric_number) differ
  if (users.length === 0 && !isUuid) {
    users = await safeQuery(
      service
        .from("profiles")
        .select("id, full_name, username, email, account_status, kyc_status, admin_role")
        .or(`full_name.ilike.${pattern},username.ilike.${pattern},email.ilike.${pattern}`)
        .limit(15)
    );
  }

  const matchedUserIds = users.map((u) => u.id).filter(Boolean);

  // 2. Query every permitted Admin Portal module in parallel
  const [
    reports,
    datingReports,
    verificationsDirect,
    verificationsByUser,
    appealsDirect,
    appealsByUser,
    events,
    communities,
    communityPosts,
    comments,
    marketplace,
    jobs,
    datingProfiles,
    services,
    accommodations,
    opportunities,
    blogArticles,
    lostAndFound,
    businesses,
    advertisements,
    archiveItems,
    activityLogs,
    notifications,
  ] = await Promise.all([
    safeQuery(
      isUuid
        ? service
            .from("reports")
            .select("id, target_type, target_id, target_title, reason, status, created_at")
            .or(`id.eq.${q},reporter_id.eq.${q},reported_user_id.eq.${q}`)
            .limit(10)
        : service
            .from("reports")
            .select("id, target_type, target_id, target_title, reason, status, created_at")
            .or(
              `target_title.ilike.${pattern},reason.ilike.${pattern},target_type.ilike.${pattern},target_id.ilike.${pattern},status.ilike.${pattern}`
            )
            .limit(10)
    ),
    safeQuery(
      isUuid
        ? service
            .from("dating_reports")
            .select("id, reporter_id, reported_user_id, reason, details, status, created_at")
            .or(`id.eq.${q},reporter_id.eq.${q},reported_user_id.eq.${q}`)
            .limit(8)
        : service
            .from("dating_reports")
            .select("id, reporter_id, reported_user_id, reason, details, status, created_at")
            .or(`reason.ilike.${pattern},details.ilike.${pattern},status.ilike.${pattern}`)
            .limit(8)
    ),
    canModerate
      ? safeQuery(
          isUuid
            ? service
                .from("verification_requests")
                .select("id, user_id, category, applicant_type, id_document_type, supporting_info, reviewer_notes, status, created_at")
                .or(`id.eq.${q},user_id.eq.${q}`)
                .limit(10)
            : service
                .from("verification_requests")
                .select("id, user_id, category, applicant_type, id_document_type, supporting_info, reviewer_notes, status, created_at")
                .or(
                  `category.ilike.${pattern},applicant_type.ilike.${pattern},id_document_type.ilike.${pattern},supporting_info.ilike.${pattern},reviewer_notes.ilike.${pattern},status.ilike.${pattern}`
                )
                .limit(10)
        )
      : Promise.resolve([]),
    canModerate && matchedUserIds.length > 0
      ? safeQuery(
          service
            .from("verification_requests")
            .select("id, user_id, category, applicant_type, id_document_type, supporting_info, reviewer_notes, status, created_at")
            .in("user_id", matchedUserIds)
            .limit(10)
        )
      : Promise.resolve([]),
    canModerate
      ? safeQuery(
          isUuid
            ? service
                .from("moderation_appeals")
                .select("id, user_id, appeal_type, reason, explanation, status, created_at")
                .or(`id.eq.${q},user_id.eq.${q}`)
                .limit(8)
            : service
                .from("moderation_appeals")
                .select("id, user_id, appeal_type, reason, explanation, status, created_at")
                .or(`appeal_type.ilike.${pattern},reason.ilike.${pattern},explanation.ilike.${pattern},status.ilike.${pattern}`)
                .limit(8)
        )
      : Promise.resolve([]),
    canModerate && matchedUserIds.length > 0
      ? safeQuery(
          service
            .from("moderation_appeals")
            .select("id, user_id, appeal_type, reason, explanation, status, created_at")
            .in("user_id", matchedUserIds)
            .limit(8)
        )
      : Promise.resolve([]),
    safeQuery(
      isUuid
        ? service.from("events").select("id, slug, title, organiser_name, venue, category, status").eq("id", q)
        : service
            .from("events")
            .select("id, slug, title, organiser_name, venue, category, status")
            .or(`title.ilike.${pattern},organiser_name.ilike.${pattern},venue.ilike.${pattern},category.ilike.${pattern}`)
            .limit(8)
    ),
    safeQuery(
      isUuid
        ? service.from("communities").select("id, slug, name, category, admin_name, campus_location").eq("id", q)
        : service
            .from("communities")
            .select("id, slug, name, category, admin_name, campus_location")
            .or(`name.ilike.${pattern},category.ilike.${pattern},admin_name.ilike.${pattern}`)
            .limit(8)
    ),
    safeQuery(
      isUuid
        ? service.from("community_posts").select("id, title, content, community_slug, community_name, author_name, created_at").eq("id", q)
        : service
            .from("community_posts")
            .select("id, title, content, community_slug, community_name, author_name, created_at")
            .or(`title.ilike.${pattern},content.ilike.${pattern},author_name.ilike.${pattern},community_name.ilike.${pattern}`)
            .limit(8)
    ),
    canModerate
      ? safeQuery(
          service
            .from("community_post_comments")
            .select("id, post_id, author_name, author_username, content, created_at")
            .or(`content.ilike.${pattern},author_name.ilike.${pattern},author_username.ilike.${pattern}`)
            .limit(6)
        )
      : Promise.resolve([]),
    safeQuery(
      isUuid
        ? service.from("marketplace_listings").select("id, slug, title, seller_name, category, campus_location, price_ngn, status").eq("id", q)
        : service
            .from("marketplace_listings")
            .select("id, slug, title, seller_name, category, campus_location, price_ngn, status")
            .or(`title.ilike.${pattern},seller_name.ilike.${pattern},category.ilike.${pattern},campus_location.ilike.${pattern}`)
            .limit(8)
    ),
    safeQuery(
      isUuid
        ? service.from("jobs").select("id, slug, title, employer_name, job_type, campus_location, status").eq("id", q)
        : service
            .from("jobs")
            .select("id, slug, title, employer_name, job_type, campus_location, status")
            .or(`title.ilike.${pattern},employer_name.ilike.${pattern},job_type.ilike.${pattern},campus_location.ilike.${pattern}`)
            .limit(8)
    ),
    canModerate
      ? safeQuery(
          isUuid
            ? service.from("dating_profiles").select("user_id, display_name, age, gender, location, bio").eq("user_id", q)
            : service
                .from("dating_profiles")
                .select("user_id, display_name, age, gender, location, bio")
                .or(`display_name.ilike.${pattern},bio.ilike.${pattern},location.ilike.${pattern}`)
                .limit(8)
        )
      : Promise.resolve([]),
    safeQuery(
      isUuid
        ? service.from("services").select("id, slug, title, provider_name, category, campus_location, status").eq("id", q)
        : service
            .from("services")
            .select("id, slug, title, provider_name, category, campus_location, status")
            .or(`title.ilike.${pattern},provider_name.ilike.${pattern},category.ilike.${pattern}`)
            .limit(8)
    ),
    safeQuery(
      isUuid
        ? service.from("accommodations").select("id, slug, title, lister_name, listing_type, area, campus_location, price_ngn, status").eq("id", q)
        : service
            .from("accommodations")
            .select("id, slug, title, lister_name, listing_type, area, campus_location, price_ngn, status")
            .or(`title.ilike.${pattern},lister_name.ilike.${pattern},area.ilike.${pattern},campus_location.ilike.${pattern}`)
            .limit(8)
    ),
    safeQuery(
      isUuid
        ? service.from("opportunities").select("id, slug, title, poster_name, source_name, opportunity_type, status").eq("id", q)
        : service
            .from("opportunities")
            .select("id, slug, title, poster_name, source_name, opportunity_type, status")
            .or(`title.ilike.${pattern},poster_name.ilike.${pattern},source_name.ilike.${pattern},opportunity_type.ilike.${pattern}`)
            .limit(8)
    ),
    safeQuery(
      isUuid
        ? service.from("blog_articles").select("id, slug, title, author_name, author_username, category, status").eq("id", q)
        : service
            .from("blog_articles")
            .select("id, slug, title, author_name, author_username, category, status")
            .or(`title.ilike.${pattern},author_name.ilike.${pattern},category.ilike.${pattern}`)
            .limit(8)
    ),
    safeQuery(
      isUuid
        ? service.from("lost_and_found_items").select("id, slug, title, item_status, area_detail, campus_location, status").eq("id", q)
        : service
            .from("lost_and_found_items")
            .select("id, slug, title, item_status, area_detail, campus_location, status")
            .or(`title.ilike.${pattern},area_detail.ilike.${pattern},campus_location.ilike.${pattern},item_status.ilike.${pattern}`)
            .limit(8)
    ),
    safeQuery(
      isUuid
        ? service.from("businesses").select("id, slug, name, business_type, campus_location, address, status").eq("id", q)
        : service
            .from("businesses")
            .select("id, slug, name, business_type, campus_location, address, status")
            .or(`name.ilike.${pattern},business_type.ilike.${pattern},campus_location.ilike.${pattern},address.ilike.${pattern}`)
            .limit(8)
    ),
    canModerate
      ? safeQuery(
          isUuid
            ? service
                .from("advertisements")
                .select("id, title, advertiser_name, format, category, payment_reference, amount_ngn, status")
                .or(`id.eq.${q},advertiser_id.eq.${q}`)
                .limit(10)
            : service
                .from("advertisements")
                .select("id, title, advertiser_name, format, category, payment_reference, amount_ngn, status")
                .or(
                  `title.ilike.${pattern},advertiser_name.ilike.${pattern},category.ilike.${pattern},payment_reference.ilike.${pattern},status.ilike.${pattern}`
                )
                .limit(10)
        )
      : Promise.resolve([]),
    canModerate
      ? safeQuery(
          service
            .from("content_moderation_archive")
            .select("id, target_table, target_id, title, reason, status, created_at")
            .or(`title.ilike.${pattern},reason.ilike.${pattern},target_table.ilike.${pattern}`)
            .limit(6)
        )
      : Promise.resolve([]),
    canModerate
      ? safeQuery(
          service
            .from("admin_activity_logs")
            .select("id, action, target_type, target_id, reason, created_at")
            .or(`action.ilike.${pattern},reason.ilike.${pattern},target_type.ilike.${pattern}`)
            .limit(6)
        )
      : Promise.resolve([]),
    safeQuery(
      service
        .from("admin_notifications")
        .select("id, title, message, category, severity, target_admin_id, target_role, href, created_at")
        .or(`title.ilike.${pattern},message.ilike.${pattern},category.ilike.${pattern}`)
        .limit(8)
    ),
  ]);

  // Build profile lookup for verification/appeals/dating reports
  const extraProfileIds = Array.from(
    new Set([
      ...verificationsDirect.map((v) => v.user_id),
      ...appealsDirect.map((a) => a.user_id),
      ...datingReports.map((d) => d.reported_user_id),
    ].filter((id) => id && !matchedUserIds.includes(id)))
  );

  const profileMap = new Map(users.map((u) => [u.id, u]));
  if (extraProfileIds.length > 0) {
    const extraProfiles = await safeQuery(
      service
        .from("profiles")
        .select("id, full_name, username, email, matric_number")
        .in("id", extraProfileIds)
    );
    for (const p of extraProfiles) profileMap.set(p.id, p);
  }

  const results = [];

  // Admin Portal sections matching query (filtered by role permission)
  for (const grp of ADMIN_NAV_GROUPS) {
    for (const item of grp.items) {
      if (item.permission && !hasAdminPermission(role, item.permission)) continue;
      if (
        item.label.toLowerCase().includes(qLower) ||
        grp.label.toLowerCase().includes(qLower) ||
        item.key.toLowerCase().includes(qLower)
      ) {
        results.push({
          group: "Admin Pages",
          id: `nav-${item.key}`,
          title: item.label,
          subtitle: `${grp.label} · Open ${item.label}`,
          href: item.href,
        });
      }
    }
  }

  for (const u of users) {
    const extra = [
      u.username ? `@${u.username}` : null,
      u.email,
      u.matric_number ? `Matric: ${u.matric_number}` : null,
      u.department,
      u.account_status || "active",
    ]
      .filter(Boolean)
      .join(" · ");
    results.push({
      group: "Users",
      id: u.id,
      title: u.full_name || "MOUAU Member",
      subtitle: extra || u.id,
      href: `/admin-portal/users?search=${encodeURIComponent(u.username || u.email || u.full_name || u.id)}`,
    });
  }

  // Deduplicate verification requests from direct text search + matched users
  const seenVerificationIds = new Set();
  for (const v of [...verificationsDirect, ...verificationsByUser]) {
    if (!v?.id || seenVerificationIds.has(v.id)) continue;
    seenVerificationIds.add(v.id);
    const applicant = profileMap.get(v.user_id);
    const applicantLabel = applicant?.full_name || "MOUAU Applicant";
    const searchTerm =
      applicant?.username || applicant?.email || applicant?.full_name || v.id;
    results.push({
      group: "Verification",
      id: v.id,
      title: `${applicantLabel} — ${v.category || "Verification"}`,
      subtitle: [
        `Status: ${v.status}`,
        applicant?.matric_number ? `Matric: ${applicant.matric_number}` : null,
        v.supporting_info ? String(v.supporting_info).slice(0, 60) : null,
      ]
        .filter(Boolean)
        .join(" · "),
      href: `/admin-portal/verification?search=${encodeURIComponent(searchTerm)}`,
    });
  }

  for (const r of reports) {
    results.push({
      group: "Reports",
      id: r.id,
      title: r.target_title || `${r.target_type || "Content"} report`,
      subtitle: `${r.reason} · Status: ${r.status}`,
      href: `/admin-portal/reports`,
    });
  }

  for (const dr of datingReports) {
    const reported = profileMap.get(dr.reported_user_id);
    results.push({
      group: "Reports",
      id: `dating-${dr.id}`,
      title: `Dating Report${reported?.full_name ? `: ${reported.full_name}` : ""}`,
      subtitle: `${dr.reason || "Report"} · Status: ${dr.status || "pending"}`,
      href: `/admin-portal/reports`,
    });
  }

  const seenAppealIds = new Set();
  for (const a of [...appealsDirect, ...appealsByUser]) {
    if (!a?.id || seenAppealIds.has(a.id)) continue;
    seenAppealIds.add(a.id);
    const appellant = profileMap.get(a.user_id);
    results.push({
      group: "Appeals",
      id: a.id,
      title: `${appellant?.full_name || "Member"} — ${a.appeal_type || "Appeal"}`,
      subtitle: `${a.reason || a.explanation || "Appeal"} · Status: ${a.status}`,
      href: `/admin-portal/appeals`,
    });
  }

  for (const a of advertisements) {
    const isPaymentHit =
      a.payment_reference && a.payment_reference.toLowerCase().includes(qLower);
    results.push({
      group: isPaymentHit ? "Payments" : "Advertisements",
      id: a.id,
      title: a.title || "Advertisement",
      subtitle: [
        a.advertiser_name,
        a.format,
        `₦${Number(a.amount_ngn || 0).toLocaleString()}`,
        a.payment_reference ? `Ref: ${a.payment_reference}` : null,
        a.status,
      ]
        .filter(Boolean)
        .join(" · "),
      href: isPaymentHit ? `/admin-portal/payments` : `/admin-portal/ads`,
    });
  }

  for (const e of events) {
    results.push({
      group: "Events",
      id: e.id,
      title: e.title,
      subtitle: [e.organiser_name, e.venue, e.status].filter(Boolean).join(" · "),
      href: canModerate ? `/admin-portal/events` : `/events/${e.slug || ""}`,
    });
  }

  for (const m of marketplace) {
    results.push({
      group: "Marketplace",
      id: m.id,
      title: m.title,
      subtitle: [m.seller_name, `₦${Number(m.price_ngn || 0).toLocaleString()}`, m.status]
        .filter(Boolean)
        .join(" · "),
      href: canModerate ? `/admin-portal/marketplace` : `/marketplace/${m.slug || ""}`,
    });
  }

  for (const j of jobs) {
    results.push({
      group: "Jobs",
      id: j.id,
      title: j.title,
      subtitle: [j.employer_name, j.job_type, j.status].filter(Boolean).join(" · "),
      href: canModerate ? `/admin-portal/jobs` : `/jobs/${j.slug || ""}`,
    });
  }

  for (const d of datingProfiles) {
    results.push({
      group: "Dating",
      id: d.user_id,
      title: `${d.display_name || "Dating Profile"}${d.age ? `, ${d.age}` : ""}`,
      subtitle: [d.gender, d.location].filter(Boolean).join(" · ") || "Dating profile",
      href: `/admin-portal/dating`,
    });
  }

  for (const c of communities) {
    results.push({
      group: "Communities",
      id: c.id,
      title: c.name,
      subtitle: [c.category, c.admin_name].filter(Boolean).join(" · "),
      href: canModerate ? `/admin-portal/communities` : `/communities/${c.slug || ""}`,
    });
  }

  for (const p of communityPosts) {
    results.push({
      group: "Community Posts",
      id: p.id,
      title: p.title || String(p.content || "").slice(0, 70),
      subtitle: `By ${p.author_name || "Member"}${p.community_name ? ` in ${p.community_name}` : ""}`,
      href: canModerate ? `/admin-portal/content` : `/communities/${p.community_slug || ""}`,
    });
  }

  for (const c of comments) {
    results.push({
      group: "Comments",
      id: c.id,
      title: String(c.content || "").slice(0, 80),
      subtitle: `Comment by ${c.author_name || c.author_username || "Member"}`,
      href: `/admin-portal/content`,
    });
  }

  for (const s of services) {
    results.push({
      group: "Services",
      id: s.id,
      title: s.title,
      subtitle: [s.provider_name, s.category, s.status].filter(Boolean).join(" · "),
      href: canModerate ? `/admin-portal/services` : `/services/${s.slug || ""}`,
    });
  }

  for (const acc of accommodations) {
    results.push({
      group: "Accommodation",
      id: acc.id,
      title: acc.title,
      subtitle: [acc.lister_name, acc.area, acc.status].filter(Boolean).join(" · "),
      href: canModerate ? `/admin-portal/accommodation` : `/accommodation/${acc.slug || ""}`,
    });
  }

  for (const opp of opportunities) {
    results.push({
      group: "Opportunities",
      id: opp.id,
      title: opp.title,
      subtitle: [opp.source_name || opp.poster_name, opp.opportunity_type, opp.status]
        .filter(Boolean)
        .join(" · "),
      href: canModerate ? `/admin-portal/opportunities` : `/opportunities/${opp.slug || ""}`,
    });
  }

  for (const b of blogArticles) {
    results.push({
      group: "Bloggers",
      id: b.id,
      title: b.title,
      subtitle: [b.author_name, b.category, b.status].filter(Boolean).join(" · "),
      href: canModerate ? `/admin-portal/bloggers` : `/bloggers/articles/${b.slug || ""}`,
    });
  }

  for (const lf of lostAndFound) {
    results.push({
      group: "Lost & Found",
      id: lf.id,
      title: lf.title,
      subtitle: [lf.item_status, lf.area_detail || lf.campus_location, lf.status]
        .filter(Boolean)
        .join(" · "),
      href: canModerate ? `/admin-portal/lost-and-found` : `/lost-and-found/${lf.slug || ""}`,
    });
  }

  for (const b of businesses) {
    results.push({
      group: "Food & Businesses",
      id: b.id,
      title: b.name,
      subtitle: [b.business_type, b.campus_location, b.status].filter(Boolean).join(" · "),
      href: canModerate ? `/admin-portal/businesses` : `/food-and-businesses/${b.slug || ""}`,
    });
  }

  for (const arc of archiveItems) {
    results.push({
      group: "Archive",
      id: arc.id,
      title: arc.title || `${arc.target_table} record`,
      subtitle: [arc.target_table, arc.reason, arc.status].filter(Boolean).join(" · "),
      href: `/admin-portal/archive`,
    });
  }

  for (const log of activityLogs) {
    results.push({
      group: "Activity Logs",
      id: log.id,
      title: log.action,
      subtitle: [log.target_type, log.reason].filter(Boolean).join(" · ") || log.created_at,
      href: `/admin-portal/logs`,
    });
  }

  for (const n of notifications) {
    if (n.target_admin_id && n.target_admin_id !== user.id) continue;
    if (role !== ADMIN_ROLES.SUPER_ADMIN && n.target_role && n.target_role !== role) continue;
    results.push({
      group: "Notifications",
      id: n.id,
      title: n.title,
      subtitle: String(n.message || "").slice(0, 80),
      href: n.href || `/admin-portal/notifications`,
    });
  }

  return NextResponse.json({ ok: true, results });
}
