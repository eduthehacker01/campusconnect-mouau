import { NextResponse } from "next/server";
import { requireAdminRole } from "@/lib/server/adminAuth";
import { fetchAdminOverviewData } from "@admin/server/overviewService";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const admin = await requireAdminRole(request);
  if (admin.error) {
    return NextResponse.json({ error: admin.error }, { status: admin.status });
  }

  const data = await fetchAdminOverviewData(admin.service);
  return NextResponse.json({
    ok: true,
    role: admin.role,
    generatedAt: new Date().toISOString(),
    ...data,
  });
}
