import { NextResponse } from "next/server";
import { ADMIN_ROLES, requireAdminRole } from "@/lib/server/adminAuth";

const MOD_AND_SUPER = [ADMIN_ROLES.SUPER_ADMIN, ADMIN_ROLES.MODERATOR];

export async function GET(request) {
  const auth = await requireAdminRole(request, MOD_AND_SUPER);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { service } = auth;
  const [adPayRes, marketPayRes, datingPayRes, passPayRes] = await Promise.all([
    service.from("ad_payments").select("*").order("verified_at", { ascending: false }).limit(100),
    service.from("marketplace_payments").select("*").order("paid_at", { ascending: false }).limit(100),
    service.from("dating_payments").select("*").order("paid_at", { ascending: false }).limit(100),
    service.from("listing_passes").select("*").order("created_at", { ascending: false }).limit(100),
  ]);

  const rows = [
    ...(adPayRes.data || []).map((p) => ({
      id: p.reference,
      stream: "Advertising",
      reference: p.reference,
      userId: p.advertiser_id,
      amountNgn: Number(p.amount_ngn || 0),
      status: p.status || "verified",
      createdAt: p.verified_at || p.created_at,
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

  const totalRevenueNgn = rows.reduce((sum, r) => sum + Number(r.amountNgn || 0), 0);

  return NextResponse.json({
    ok: true,
    payments: rows.slice(0, 200),
    totalRevenueNgn,
    counts: {
      ads: (adPayRes.data || []).length,
      marketplace: (marketPayRes.data || []).length,
      dating: (datingPayRes.data || []).length,
      passes: (passPayRes.data || []).length,
    },
  });
}
