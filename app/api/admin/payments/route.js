import { NextResponse } from "next/server";
import { ADMIN_ROLES, requireAdminRole } from "@/lib/server/adminAuth";

const MOD_AND_SUPER = [ADMIN_ROLES.SUPER_ADMIN, ADMIN_ROLES.MODERATOR];

function getMonthKey(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(d);
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  return year && month ? `${year}-${month}` : null;
}

export async function GET(request) {
  const auth = await requireAdminRole(request, MOD_AND_SUPER);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { service } = auth;
  const [adPayRes, marketPayRes, datingPayRes, passPayRes] = await Promise.all([
    service.from("ad_payments").select("*").order("paid_at", { ascending: false }).limit(500),
    service.from("marketplace_payments").select("*").order("paid_at", { ascending: false }).limit(500),
    service.from("dating_payments").select("*").order("paid_at", { ascending: false }).limit(500),
    service.from("listing_passes").select("*").order("created_at", { ascending: false }).limit(500),
  ]);

  const rawRows = [
    ...(adPayRes.data || []).map((p) => ({
      id: p.reference,
      stream: "Advertising",
      reference: p.reference,
      userId: p.advertiser_id,
      amountNgn:
        p.amount_kobo != null
          ? Math.round(Number(p.amount_kobo || 0) / 100)
          : Number(p.amount_ngn || 0),
      status: p.status || "success",
      createdAt: p.paid_at || p.verified_at || p.created_at,
    })),
    ...(marketPayRes.data || []).map((p) => ({
      id: p.reference,
      stream: "Marketplace Listing",
      reference: p.reference,
      userId: p.user_id,
      amountNgn: Math.round(Number(p.amount_kobo || 0) / 100),
      status: p.status || "success",
      createdAt: p.paid_at,
    })),
    ...(datingPayRes.data || []).map((p) => ({
      id: p.reference,
      stream: "Dating Access",
      reference: p.reference,
      userId: p.user_id,
      amountNgn: Math.round(Number(p.amount_kobo || 0) / 100),
      status: p.status || "success",
      createdAt: p.paid_at,
    })),
    ...(passPayRes.data || []).map((p) => ({
      id: p.id,
      stream: `Publish Pass (${p.listing_type})`,
      reference: p.reference,
      userId: p.user_id,
      amountNgn: Number(p.amount_ngn || 0),
      status: p.used_at ? "used" : "available",
      createdAt: p.created_at,
    })),
  ].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

  // Resolve payer display names & usernames from profiles in one batch query
  const userIds = Array.from(new Set(rawRows.map((r) => r.userId).filter(Boolean)));
  const profileMap = new Map();
  if (userIds.length > 0) {
    const { data: profiles } = await service
      .from("profiles")
      .select("id, full_name, username, email")
      .in("id", userIds);
    for (const prof of profiles || []) {
      profileMap.set(prof.id, prof);
    }
  }

  const rows = rawRows.map((r) => {
    const prof = r.userId ? profileMap.get(r.userId) : null;
    const fullName = prof?.full_name?.trim() || "";
    const username = prof?.username?.trim() || "";
    const email = prof?.email?.trim() || "";
    const userName = fullName || (username ? `@${username}` : email || "Unknown User");
    return {
      ...r,
      monthKey: getMonthKey(r.createdAt),
      userName,
      userUsername: username || null,
    };
  });

  const totalRevenueNgn = rows.reduce((sum, r) => sum + Number(r.amountNgn || 0), 0);
  const currentMonthKey = getMonthKey(new Date().toISOString());
  const currentMonthRevenueNgn = rows
    .filter((r) => r.monthKey === currentMonthKey)
    .reduce((sum, r) => sum + Number(r.amountNgn || 0), 0);

  return NextResponse.json({
    ok: true,
    payments: rows.slice(0, 500),
    totalRevenueNgn,
    currentMonthKey,
    currentMonthRevenueNgn,
    counts: {
      ads: (adPayRes.data || []).length,
      marketplace: (marketPayRes.data || []).length,
      dating: (datingPayRes.data || []).length,
      passes: (passPayRes.data || []).length,
    },
  });
}
