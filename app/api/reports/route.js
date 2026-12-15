import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";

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
  "Other",
]);

const ALLOWED_TARGETS = new Set([
  "marketplace",
  "job",
  "event",
  "service",
  "accommodation",
  "lost-and-found",
  "business",
  "community_post",
  "community_comment",
  "advertisement",
]);

// Sliding-window rate limit: max 5 reports per 15 minutes per IP
const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_WINDOW = 5;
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
      return NextResponse.json(
        { error: "Invalid request payload." },
        { status: 400 }
      );
    }

    // Spam protection 1: hidden honeypot field must remain empty
    if (body.website && String(body.website).trim() !== "") {
      return NextResponse.json({ ok: true, filtered: true }, { status: 200 });
    }

    // Spam protection 2: reject automated instant submissions (< 1.2s)
    const openedAt = Number(body.openedAt || 0);
    if (openedAt > 0 && Date.now() - openedAt < 1200) {
      return NextResponse.json(
        { error: "Please take a moment to select a reason before submitting." },
        { status: 400 }
      );
    }

    const targetType = String(body.targetType || "").trim().toLowerCase();
    const targetId = String(body.targetId || "").trim().slice(0, 120);
    const targetTitle = String(body.targetTitle || "").trim().slice(0, 180);
    const reason = String(body.reason || "").trim();
    const details = String(body.details || "").trim().slice(0, 500);

    if (!ALLOWED_TARGETS.has(targetType) || !targetId) {
      return NextResponse.json(
        { error: "Invalid listing reference." },
        { status: 400 }
      );
    }

    if (!ALLOWED_REASONS.has(reason)) {
      return NextResponse.json(
        { error: "Please select a valid report reason." },
        { status: 400 }
      );
    }

    let persisted = false;
    const supabase = getSupabaseServerClient();
    if (supabase) {
      const { error } = await supabase.from("reports").insert({
        reporter_id: null,
        target_type: targetType,
        target_id: targetId,
        target_title: targetTitle || null,
        reason,
        details: details || null,
        is_guest_report: true,
        status: "open",
      });
      if (!error) {
        persisted = true;
      }
    }

    return NextResponse.json(
      {
        ok: true,
        persisted,
        message:
          "Thank you. Your safety report has been received for moderation review.",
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
