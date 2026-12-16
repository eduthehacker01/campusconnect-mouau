import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/server/adminAuth";
import { getServiceClient } from "@/lib/server/datingPayments";
import { autoRestoreExpiredSuspensions } from "@admin/server/auditAndAlerts";

export async function GET(request) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const service = getServiceClient();
  if (!service) {
    return NextResponse.json({ error: "Database service unavailable." }, { status: 503 });
  }

  await autoRestoreExpiredSuspensions(service, auth.user.id);

  const [profileRes, warningsRes] = await Promise.all([
    service
      .from("profiles")
      .select("id, account_status, suspended_until, suspension_reason, banned_at, ban_reason, kyc_status")
      .eq("id", auth.user.id)
      .maybeSingle(),
    service
      .from("user_warnings")
      .select("id, reason, notes, created_at")
      .eq("user_id", auth.user.id)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  return NextResponse.json({
    ok: true,
    account_status: profileRes.data?.account_status || "active",
    suspended_until: profileRes.data?.suspended_until || null,
    suspension_reason: profileRes.data?.suspension_reason || null,
    banned_at: profileRes.data?.banned_at || null,
    ban_reason: profileRes.data?.ban_reason || null,
    kyc_status: profileRes.data?.kyc_status || "unverified",
    warnings: warningsRes.data || [],
  });
}
