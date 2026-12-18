import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/server/adminAuth";
import { getServiceClient } from "@/lib/server/datingPayments";
import {
  hashOtp,
  normalizePhoneE164,
  timingSafeEqualHex,
} from "@/lib/server/phoneOtp";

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
  const code = String(body?.code || "").replace(/\D/g, "").trim();

  if (!phoneE164) {
    return NextResponse.json({ error: "Invalid phone number." }, { status: 400 });
  }
  if (!/^\d{6}$/.test(code)) {
    return NextResponse.json(
      { error: "Enter the 6-digit verification code sent to your phone." },
      { status: 400 }
    );
  }

  const { data: challenge, error: fetchErr } = await service
    .from("phone_verification_otps")
    .select("*")
    .eq("user_id", auth.user.id)
    .eq("phone_e164", phoneE164)
    .is("consumed_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (fetchErr || !challenge) {
    return NextResponse.json(
      { error: "No active OTP found for this phone number. Request a new code." },
      { status: 400 }
    );
  }

  if (new Date(challenge.expires_at).getTime() <= Date.now()) {
    return NextResponse.json(
      { error: "This verification code has expired. Please request a new one." },
      { status: 400 }
    );
  }

  if (Number(challenge.attempts || 0) >= Number(challenge.max_attempts || 5)) {
    return NextResponse.json(
      { error: "Too many incorrect attempts. Please request a new code." },
      { status: 429 }
    );
  }

  const expectedHash = hashOtp(auth.user.id, phoneE164, code);
  const matched = timingSafeEqualHex(challenge.otp_hash, expectedHash);

  if (!matched) {
    await service
      .from("phone_verification_otps")
      .update({ attempts: Number(challenge.attempts || 0) + 1 })
      .eq("id", challenge.id);
    return NextResponse.json(
      { error: "Incorrect verification code. Please check and try again." },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();

  await service
    .from("phone_verification_otps")
    .update({ consumed_at: nowIso })
    .eq("id", challenge.id);

  const { error: profErr } = await service
    .from("profiles")
    .update({
      phone_number: phoneE164,
      phone_verified: true,
      phone_verified_at: nowIso,
      updated_at: nowIso,
    })
    .eq("id", auth.user.id);

  if (profErr) {
    return NextResponse.json(
      { error: profErr.message || "Could not update phone verification status." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    phoneNumber: phoneE164,
    phoneVerified: true,
    phoneVerifiedAt: nowIso,
  });
}
