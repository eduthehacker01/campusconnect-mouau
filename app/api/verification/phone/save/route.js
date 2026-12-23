import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/server/adminAuth";
import { getServiceClient } from "@/lib/server/datingPayments";
import { normalizePhoneE164 } from "@/lib/server/phoneOtp";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const service = getServiceClient();
  if (!service) {
    return NextResponse.json(
      { error: "Server verification service is not configured." },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  const phoneE164 = normalizePhoneE164(body?.phoneNumber);
  if (!phoneE164) {
    return NextResponse.json(
      { error: "Enter a valid Nigerian phone number (e.g. 08012345678 or +2348012345678)." },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();
  const { error: profErr } = await service
    .from("profiles")
    .update({
      phone_number: phoneE164,
      updated_at: nowIso,
    })
    .eq("id", auth.user.id);

  if (profErr) {
    return NextResponse.json(
      { error: profErr.message || "Could not save phone number." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    phoneNumber: phoneE164,
  });
}
