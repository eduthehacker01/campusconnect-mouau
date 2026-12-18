import crypto from "crypto";

/**
 * Normalize a Nigerian or international phone number into E.164 format (+234...).
 */
export function normalizePhoneE164(raw) {
  const digits = String(raw || "").replace(/[^\d+]/g, "").trim();
  if (!digits) return null;

  if (digits.startsWith("+")) {
    const clean = `+${digits.slice(1).replace(/\D/g, "")}`;
    return /^\+[1-9]\d{9,14}$/.test(clean) ? clean : null;
  }
  // Nigerian local format: 080..., 081..., 090..., 070..., 091...
  if (/^0[789][01]\d{8}$/.test(digits)) {
    return `+234${digits.slice(1)}`;
  }
  if (/^234[789][01]\d{8}$/.test(digits)) {
    return `+${digits}`;
  }
  return null;
}

export function generateSixDigitOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(userId, phoneE164, otpCode) {
  const pepper =
    process.env.OTP_HASH_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "mouau-otp-pepper";
  return crypto
    .createHmac("sha256", pepper)
    .update(`${userId}:${phoneE164}:${String(otpCode).trim()}`)
    .digest("hex");
}

export function timingSafeEqualHex(a, b) {
  try {
    const bufA = Buffer.from(String(a || ""), "hex");
    const bufB = Buffer.from(String(b || ""), "hex");
    if (bufA.length !== bufB.length || bufA.length === 0) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

export function getConfiguredSmsProvider() {
  if (process.env.TERMII_API_KEY) {
    return {
      configured: true,
      provider: "termii",
      missingEnv: [],
    };
  }
  if (
    process.env.TWILIO_ACCOUNT_SID &&
    process.env.TWILIO_AUTH_TOKEN &&
    process.env.TWILIO_FROM_NUMBER
  ) {
    return {
      configured: true,
      provider: "twilio",
      missingEnv: [],
    };
  }
  return {
    configured: false,
    provider: null,
    missingEnv: [
      "TERMII_API_KEY (and optional TERMII_SENDER_ID) — recommended for Nigeria",
      "OR TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER",
    ],
  };
}

/**
 * Dispatches an OTP via the configured real SMS provider (Termii or Twilio).
 * Never simulates success when no provider is configured.
 */
export async function sendSmsOtp({ phoneE164, otpCode }) {
  const cfg = getConfiguredSmsProvider();
  if (!cfg.configured) {
    return {
      ok: false,
      providerMissing: true,
      error:
        "SMS OTP verification provider is not configured on the server yet. Configure Termii (TERMII_API_KEY) or Twilio credentials to enable phone verification.",
      missingEnv: cfg.missingEnv,
    };
  }

  const message = `Your MOUAU Connect Marketplace verification code is ${otpCode}. It expires in 10 minutes. Never share this code with anyone.`;

  if (cfg.provider === "termii") {
    const baseUrl = (process.env.TERMII_BASE_URL || "https://v3.api.termii.com").replace(/\/$/, "");
    const res = await fetch(`${baseUrl}/api/sms/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: process.env.TERMII_API_KEY,
        to: phoneE164.replace(/^\+/, ""),
        from: process.env.TERMII_SENDER_ID || "MOUAUConn",
        sms: message,
        type: "plain",
        channel: process.env.TERMII_CHANNEL || "generic",
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.code === "400" || json.message?.toLowerCase?.().includes("error")) {
      return {
        ok: false,
        providerMissing: false,
        error: json.message || "SMS provider rejected the OTP request.",
      };
    }
    return { ok: true, provider: "termii" };
  }

  // Twilio SMS API
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const auth = Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64");
  const params = new URLSearchParams({
    To: phoneE164,
    From: process.env.TWILIO_FROM_NUMBER,
    Body: message,
  });
  const res = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    }
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      ok: false,
      providerMissing: false,
      error: json.message || "SMS provider rejected the OTP request.",
    };
  }
  return { ok: true, provider: "twilio" };
}
