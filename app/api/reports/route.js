import crypto from "crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { getServiceClient } from "@/lib/server/datingPayments";
import {
  classifyReportSeverity,
  computeQualifyingReportMap,
  createAdminNotification,
  getPlatformSettings,
} from "@admin/server/auditAndAlerts";

const ALLOWED_REASONS = new Set([
  "Suspected Scam / Fraud",
  "Inaccurate or Misleading Info",
  "Duplicate Listing",
  "Inappropriate Content",
  "Item Already Sold / Unavailable",
  "Fraudulent listing",
  "Misleading information",
  "Prohibited product",
  "Inappropriate images",
  "Suspicious seller",
  "Scam advertisement",
  "Fake investment promise",
  "Misleading claim",
  "Prohibited or illegal product",
  "Impersonation",
  "Fraudulent job advert",
  "Malicious link",
  "Harassment",
  "Spam",
  "Hate Speech or Abuse",
  "Underage or Fake Profile",
  "Other",
]);

const ALLOWED_TARGETS = new Set([
  "user",
  "profile",
  "dating",
  "dating_profile",
  "post",
  "community_post",
  "comment",
  "community_comment",
  "community",
  "marketplace",
  "job",
  "event",
  "service",
  "accommodation",
  "opportunity",
  "blog",
  "article",
  "lost-and-found",
  "business",
  "advertisement",
]);

// Sliding-window rate limit: max 8 reports per 15 minutes per IP
const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_WINDOW = 8;
const ipHits = new Map();

function isRateLimited(ip) {
  const now = Date.now();
  const timestamps = (ipHits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (timestamps.length >= MAX_PER_WINDOW) {
    ipHits.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  ipHits.set(ip, timestamps);
  return false;
}

function hashIp(ip) {
  return crypto.createHash("sha256").update(String(ip || "anon")).digest("hex").slice(0, 24);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function resolveTargetOwner(service, targetType, targetId, explicitReportedUserId) {
  if (explicitReportedUserId && UUID_RE.test(String(explicitReportedUserId))) {
    return String(explicitReportedUserId);
  }
  if (!service || !targetId) return null;

  if (["user", "profile", "dating", "dating_profile"].includes(targetType)) {
    if (UUID_RE.test(targetId)) return targetId;
    const { data } = await service
      .from("profiles")
      .select("id")
      .ilike("username", targetId.replace(/^@/, ""))
      .maybeSingle();
    return data?.id || null;
  }

  const lookupMap = {
    marketplace: { table: "marketplace_listings", ownerCol: "seller_id", slugCol: "slug" },
    job: { table: "jobs", ownerCol: "employer_id", slugCol: "slug" },
    event: { table: "events", ownerCol: "organiser_id", slugCol: "slug" },
    service: { table: "services", ownerCol: "provider_id", slugCol: "slug" },
    accommodation: { table: "accommodations", ownerCol: "lister_id", slugCol: "slug" },
    opportunity: { table: "opportunities", ownerCol: "poster_id", slugCol: "slug" },
    blog: { table: "blog_articles", ownerCol: "author_id", slugCol: "slug" },
    article: { table: "blog_articles", ownerCol: "author_id", slugCol: "slug" },
    "lost-and-found": { table: "lost_and_found_items", ownerCol: "reporter_id", slugCol: "slug" },
    business: { table: "businesses", ownerCol: "owner_id", slugCol: "slug" },
    community: { table: "communities", ownerCol: "admin_id", slugCol: "slug" },
    community_post: { table: "community_posts", ownerCol: "author_id", slugCol: null },
    post: { table: "community_posts", ownerCol: "author_id", slugCol: null },
    community_comment: { table: "community_post_comments", ownerCol: "author_id", slugCol: null },
    blog_comment: { table: "blog_article_comments", ownerCol: "author_id", slugCol: null },
    comment: { table: "community_post_comments", ownerCol: "author_id", slugCol: null },
    advertisement: { table: "advertisements", ownerCol: "advertiser_id", slugCol: null },
  };

  const spec = lookupMap[targetType];
  if (!spec) return null;

  try {
    const col = UUID_RE.test(targetId) ? "id" : spec.slugCol || "id";
    const { data } = await service
      .from(spec.table)
      .select(spec.ownerCol)
      .eq(col, targetId)
      .maybeSingle();
    return data?.[spec.ownerCol] || null;
  } catch {
    return null;
  }
}

export async function POST(request) {
  try {
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "local";

    if (isRateLimited(ip)) {
      return NextResponse.json(
        {
          error:
            "Too many reports submitted recently. Please wait a few minutes before submitting another report.",
        },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
    }

    // Spam protection: hidden honeypot field must remain empty
    if (body.website && String(body.website).trim() !== "") {
      return NextResponse.json({ ok: true, filtered: true }, { status: 200 });
    }

    const openedAt = Number(body.openedAt || 0);
    if (openedAt > 0 && Date.now() - openedAt < 1000) {
      return NextResponse.json(
        { error: "Please take a moment to review the report details before submitting." },
        { status: 400 }
      );
    }

    const targetType = String(body.targetType || "").trim().toLowerCase();
    const targetId = String(body.targetId || "").trim().slice(0, 120);
    const targetTitle = String(body.targetTitle || "").trim().slice(0, 180);
    const reason = String(body.reason || "").trim();
    const details = String(body.details || "").trim().slice(0, 500);

    if (!ALLOWED_TARGETS.has(targetType) || !targetId) {
      return NextResponse.json({ error: "Invalid report target reference." }, { status: 400 });
    }

    // Allow custom user-entered reason up to 120 chars if valid string, otherwise standard reason
    if (!reason || (!ALLOWED_REASONS.has(reason) && (reason.length < 3 || reason.length > 120))) {
      return NextResponse.json({ error: "Please select a valid report reason." }, { status: 400 });
    }

    // Authenticate caller if Bearer token is present
    let reporterUser = null;
    const token = (request.headers.get("authorization") || "")
      .replace(/^Bearer\s+/i, "")
      .trim();
    const anonClient = getSupabaseServerClient();
    if (token && anonClient) {
      try {
        const { data: uData } = await anonClient.auth.getUser(token);
        if (uData?.user?.id) {
          reporterUser = uData.user;
        }
      } catch {}
    }

    const service = getServiceClient();
    const userScopedClient =
      !service &&
      token &&
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
        ? createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL,
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
            {
              global: { headers: { Authorization: `Bearer ${token}` } },
              auth: { persistSession: false, autoRefreshToken: false },
            }
          )
        : null;
    const db = service || userScopedClient || anonClient;
    if (!db) {
      return NextResponse.json({ error: "Report storage is currently unavailable." }, { status: 503 });
    }

    const reportedUserId = await resolveTargetOwner(
      service || anonClient,
      targetType,
      targetId,
      body.reportedUserId
    );

    if (reporterUser?.id && reportedUserId && reporterUser.id === reportedUserId) {
      return NextResponse.json({ error: "You cannot report your own content or account." }, { status: 400 });
    }

    const fingerprint = reporterUser ? null : hashIp(ip);

    // Duplicate protection: prevent same reporter from inflating qualifying count on same item
    if (service) {
      try {
        let dupQuery = service
          .from("reports")
          .select("id")
          .eq("target_type", targetType)
          .eq("target_id", targetId)
          .limit(1);

        dupQuery = reporterUser
          ? dupQuery.eq("reporter_id", reporterUser.id)
          : dupQuery.eq("reporter_fingerprint", fingerprint);

        const { data: existingDup } = await dupQuery.maybeSingle();
        if (existingDup?.id) {
          return NextResponse.json(
            {
              error: "You have already reported this item. Our moderation team is reviewing it.",
              duplicate: true,
            },
            { status: 409 }
          );
        }
      } catch {}
    }

    const insertRow = {
      reporter_id: reporterUser ? reporterUser.id : null,
      reported_user_id: reportedUserId,
      target_type: targetType,
      target_id: targetId,
      target_title: targetTitle || null,
      reason: reason.slice(0, 120),
      details: details || null,
      is_guest_report: !reporterUser,
      reporter_fingerprint: fingerprint,
      status: "pending",
    };

    const runInsert = async (payload) => {
      const q = db.from("reports").insert(payload);
      return service ? q.select("id").maybeSingle() : q;
    };

    let insertRes = await runInsert(insertRow);

    if (insertRes.error?.code === "23505") {
      return NextResponse.json(
        {
          error: "You have already reported this item. Our moderation team is reviewing it.",
          duplicate: true,
        },
        { status: 409 }
      );
    }

    // Safe fallback if migration 053 columns/constraints haven't been run yet in remote DB
    if (insertRes.error) {
      insertRes = await runInsert({
        reporter_id: reporterUser ? reporterUser.id : null,
        target_type: targetType,
        target_id: targetId,
        target_title: targetTitle || null,
        reason: reason.slice(0, 120),
        details: details || null,
        is_guest_report: !reporterUser,
        status: "open",
      });
    }

    if (insertRes.error?.code === "23505") {
      return NextResponse.json(
        {
          error: "You have already reported this item. Our moderation team is reviewing it.",
          duplicate: true,
        },
        { status: 409 }
      );
    }

    if (insertRes.error) {
      return NextResponse.json(
        { error: insertRes.error.message || "Unable to save safety report." },
        { status: 400 }
      );
    }

    // Create admin alert & evaluate 10-report threshold when service role is available
    if (service) {
      try {
        await createAdminNotification(service, {
          targetRole: null,
          type: "new_report",
          severity: "info",
          title: `New ${targetType.replace(/_/g, " ")} report: ${reason.slice(0, 60)}`,
          body: targetTitle ? `Target: ${targetTitle}` : `Target ID: ${targetId}`,
          href: "/admin-portal/reports",
        });

        if (reportedUserId) {
          const settings = await getPlatformSettings(service);
          const bucketMap = await computeQualifyingReportMap(service);
          const count = bucketMap.get(reportedUserId)?.qualifyingCount || 0;
          const severityInfo = classifyReportSeverity(count, settings);

          if (count >= settings.critical_report_threshold) {
            await createAdminNotification(service, {
              targetRole: null,
              type: "critical_report_threshold",
              severity: "critical",
              title: `CRITICAL: Account reached ${count} qualifying reports`,
              body: `User ${reportedUserId} triggered the ${settings.critical_report_threshold}-report critical threshold (${severityInfo.label}). Human moderator review required — no automatic ban applied.`,
              href: `/admin-portal/reports?reportedUserId=${reportedUserId}`,
            });
          } else if (count >= settings.high_priority_report_threshold) {
            await createAdminNotification(service, {
              targetRole: "moderator",
              type: "high_priority_report_threshold",
              severity: "warning",
              title: `High-priority user alert: ${count} qualifying reports`,
              body: `User ${reportedUserId} has ${count} qualifying reports awaiting review.`,
              href: `/admin-portal/reports?reportedUserId=${reportedUserId}`,
            });
          }
        }
      } catch {}
    }

    return NextResponse.json(
      {
        ok: true,
        persisted: true,
        reportId: insertRes.data?.id || null,
        message: "Thank you. Your safety report has been received for moderation review.",
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to submit report right now. Please try again later." },
      { status: 500 }
    );
  }
}
