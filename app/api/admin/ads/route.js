import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import {
  ADMIN_ROLES,
  requireAdminRole,
  resolveAdminContext,
  requireAuthenticatedUser,
} from "@/lib/server/adminAuth";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const ctx = await resolveAdminContext(auth.user);
  if (!ctx.isAdmin) {
    return NextResponse.json({ isAdmin: false, role: null, campaigns: [] }, { status: 200 });
  }

  const admin = await requireAdminRole(request, [
    ADMIN_ROLES.SUPER_ADMIN,
    ADMIN_ROLES.MODERATOR,
    ADMIN_ROLES.SUPPORT_ADMIN,
  ]);
  if (admin.error) {
    return NextResponse.json({ error: admin.error }, { status: admin.status });
  }

  const { data: campaigns, error } = await admin.service
    .from("advertisements")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    isAdmin: true,
    role: admin.role,
    campaigns: Array.isArray(campaigns) ? campaigns : [],
  });
}

export async function PATCH(request) {
  const admin = await requireAdminRole(request, [
    ADMIN_ROLES.SUPER_ADMIN,
    ADMIN_ROLES.MODERATOR,
  ]);
  if (admin.error) {
    return NextResponse.json({ error: admin.error }, { status: admin.status });
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const adId = typeof body.adId === "string" ? body.adId.trim() : "";
  const action = typeof body.action === "string" ? body.action.trim() : "";
  const rejectionReason =
    typeof body.rejectionReason === "string" ? body.rejectionReason.trim().slice(0, 500) : "";

  if (!adId || !action) {
    return NextResponse.json({ error: "Missing campaign or action." }, { status: 400 });
  }

  const { data: campaign, error: fetchErr } = await admin.service
    .from("advertisements")
    .select("*")
    .eq("id", adId)
    .maybeSingle();

  if (fetchErr || !campaign) {
    return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
  }

  // Prevent advertiser self-approval even if an advertiser later becomes an admin
  if (
    (action === "approve" || action === "reject") &&
    campaign.advertiser_id === admin.user.id &&
    process.env.ALLOW_SELF_AD_REVIEW !== "true"
  ) {
    return NextResponse.json(
      { error: "Advertisers cannot approve or reject their own campaigns." },
      { status: 403 }
    );
  }

  const now = new Date();
  let updates = {};

  if (action === "approve") {
    if (!campaign.payment_reference) {
      return NextResponse.json(
        { error: "Unpaid campaigns cannot be approved until Paystack payment is verified." },
        { status: 400 }
      );
    }
    const startMs = new Date(campaign.starts_at).getTime();
    const safeStart =
      Number.isFinite(startMs) && startMs > now.getTime() ? new Date(startMs) : now;
    const durationDays = Math.max(1, Number(campaign.duration_days || 1));
    const safeExpiry = new Date(safeStart.getTime() + durationDays * 86_400_000);
    const shouldBeActive = safeStart.getTime() <= now.getTime();

    updates = {
      status: shouldBeActive ? "active" : "approved",
      rejection_reason: null,
      reviewed_by: admin.user.id,
      reviewed_at: now.toISOString(),
      starts_at: safeStart.toISOString(),
      expires_at: safeExpiry.toISOString(),
    };
  } else if (action === "reject") {
    if (!rejectionReason || rejectionReason.length < 5) {
      return NextResponse.json(
        { error: "Please provide a clear rejection reason (at least 5 characters)." },
        { status: 400 }
      );
    }
    updates = {
      status: "rejected",
      rejection_reason: rejectionReason,
      reviewed_by: admin.user.id,
      reviewed_at: now.toISOString(),
    };
  } else if (action === "pause") {
    if (!["active", "approved"].includes(campaign.status)) {
      return NextResponse.json(
        { error: "Only approved or active campaigns can be paused." },
        { status: 400 }
      );
    }
    updates = { status: "paused" };
  } else if (action === "resume") {
    if (campaign.status !== "paused" || !campaign.payment_reference) {
      return NextResponse.json(
        { error: "Only paused paid campaigns can be resumed." },
        { status: 400 }
      );
    }
    if (new Date(campaign.expires_at).getTime() <= now.getTime()) {
      return NextResponse.json(
        { error: "Cannot resume an expired campaign." },
        { status: 400 }
      );
    }
    updates = { status: "active" };
  } else {
    return NextResponse.json({ error: "Unsupported moderation action." }, { status: 400 });
  }

  const { data: updated, error: updateErr } = await admin.service
    .from("advertisements")
    .update(updates)
    .eq("id", campaign.id)
    .select("*")
    .single();

  if (updateErr) {
    return NextResponse.json({ error: updateErr.message }, { status: 500 });
  }

  for (const path of [
    "/",
    "/advertise",
    "/marketplace",
    "/food-and-businesses",
    "/services",
    "/events",
    "/communities",
    "/accommodation",
    "/people",
  ]) {
    try {
      revalidatePath(path);
    } catch {}
  }

  return NextResponse.json({ ok: true, campaign: updated });
}
