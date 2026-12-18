import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/server/adminAuth";
import { getServiceClient } from "@/lib/server/datingPayments";
import {
  generateSixDigitOtp,
  getConfiguredSmsProvider,
  hashOtp,
  normalizePhoneE164,
  sendSmsOtp,
} from "@/lib/server/phoneOtp";

export const dynamic = "force-dynamic";

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const COOLDOWN_MS = 60 * 1000; // 1 request per minute
const MAX_PER_HOUR = 5;

export async function GET(request) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const cfg = getConfiguredSmsProvider();
  return NextResponse.json({
    ok: true,
    smsConfigured: cfg.configured,
    provider: cfg.provider,
    missingEnv: cfg.missingEnv,
  });
}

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

  const cfg = getConfiguredSmsProvider();
  if (!cfg.configured) {
    return NextResponse.json(
      {
        error:
          "SMS/OTP provider is not configured on the server yet. Phone verification cannot be simulated.",
        providerMissing: true,
        missingEnv: cfg.missingEnv,
      },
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

  // Rate limit per user: max 1 per 60s and max 5 per hour
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { data: recentOtps, error: recentErr } = await service
    .from("phone_verification_otps")
    .select("id, created_at")
    .eq("user_id", auth.user.id)
    .gte("created_at", oneHourAgo)
    .order("created_at", { ascending: false });

  if (recentErr) {
    return NextResponse.json(
      { error: "Phone verification database migration (057) is not applied yet." },
      { status: 503 }
    );
  }

  if ((recentOtps || []).length >= MAX_PER_HOUR) {
    return NextResponse.json(
      { error: "Too many OTP requests. Please wait an hour and try again." },
      { status: 429 }
    );
  }

  const latest = recentOtps?.[0];
  if (latest && Date.now() - new Date(latest.created_at).getTime() < COOLDOWN_MS) {
    return NextResponse.json(
      { error: "Please wait 60 seconds before requesting another OTP." },
      { status: 429 }
    );
  }

  const otpCode = generateSixDigitOtp();
  const otpHash = hashOtp(auth.user.id, phoneE164, otpCode);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();

  const smsRes = await sendSmsOtp({ phoneE164, otpCode });
  if (!smsRes.ok) {
    return NextResponse.json(
      {
        error: smsRes.error || "Could not send verification SMS.",
        providerMissing: Boolean(smsRes.providerMissing),
      },
      { status: smsRes.providerMissing ? 503 : 502 }
    );
  }

  const { error: insertErr } = await service.from("phone_verification_otps").insert({
    user_id: auth.user.id,
    phone_e164: phoneE164,
    otp_hash: otpHash,
    expires_at: expiresAt,
  });

  if (insertErr) {
    return NextResponse.json(
      { error: "Could not store OTP verification challenge." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    phoneE164,
    expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
    message: `Verification code sent to ${phoneE164}.`,
  });
}
