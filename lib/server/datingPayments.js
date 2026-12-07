import { createClient } from "@supabase/supabase-js";
import {
  DATING_ACCESS_DAYS,
  DATING_FEE_KOBO,
} from "@/lib/constants/dating";

const DAY_MS = 24 * 60 * 60 * 1000;

export function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function paystackConfigured() {
  return Boolean(process.env.PAYSTACK_SECRET_KEY && getServiceClient());
}

export async function fetchPaystackTransaction(reference) {
  const res = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    {
      headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` },
      cache: "no-store",
    }
  );
  if (!res.ok) return null;
  const json = await res.json();
  return json?.status ? json.data : null;
}

/**
 * Grants / extends dating access for a verified Paystack transaction.
 * Idempotent: the same reference is only ever applied once.
 * `expectedUserId` (optional) must match the user stored in the payment metadata.
 */
export async function applyDatingPayment(transaction, expectedUserId = null) {
  const service = getServiceClient();
  if (!service) return { ok: false, error: "Server is not configured for payments." };
  if (!transaction) return { ok: false, error: "Payment could not be verified." };

  const userId = transaction?.metadata?.user_id;
  if (transaction.status !== "success") {
    return { ok: false, error: "Payment was not successful." };
  }
  if (transaction.currency && transaction.currency !== "NGN") {
    return { ok: false, error: "Unexpected payment currency." };
  }
  if (Number(transaction.amount) < DATING_FEE_KOBO) {
    return { ok: false, error: "Payment amount is lower than the entry fee." };
  }
  if (!userId) {
    return { ok: false, error: "Payment is missing account details." };
  }
  if (expectedUserId && expectedUserId !== userId) {
    return { ok: false, error: "This payment belongs to a different account." };
  }

  const reference = transaction.reference;

  const { data: existingPayment } = await service
    .from("dating_payments")
    .select("reference, user_id")
    .eq("reference", reference)
    .maybeSingle();

  if (existingPayment) {
    const { data: access } = await service
      .from("dating_access")
      .select("paid_until")
      .eq("user_id", userId)
      .maybeSingle();
    return { ok: true, alreadyApplied: true, paidUntil: access?.paid_until || null };
  }

  const { error: payErr } = await service.from("dating_payments").insert({
    reference,
    user_id: userId,
    amount_kobo: Number(transaction.amount),
    status: "success",
  });

  // Unique violation => another request (e.g. the webhook) just applied it.
  if (payErr) {
    if (payErr.code === "23505") {
      const { data: access } = await service
        .from("dating_access")
        .select("paid_until")
        .eq("user_id", userId)
        .maybeSingle();
      return { ok: true, alreadyApplied: true, paidUntil: access?.paid_until || null };
    }
    return {
      ok: false,
      error: `Could not record payment (${payErr.code || "db"}: ${payErr.message}).`,
    };
  }

  const { data: current } = await service
    .from("dating_access")
    .select("paid_until")
    .eq("user_id", userId)
    .maybeSingle();

  const base =
    current?.paid_until && new Date(current.paid_until).getTime() > Date.now()
      ? new Date(current.paid_until).getTime()
      : Date.now();
  const paidUntil = new Date(base + DATING_ACCESS_DAYS * DAY_MS).toISOString();

  const { error: accessErr } = await service.from("dating_access").upsert(
    {
      user_id: userId,
      paid_until: paidUntil,
      last_reference: reference,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );
  if (accessErr) {
    return {
      ok: false,
      error: `Could not activate access (${accessErr.code || "db"}: ${accessErr.message}).`,
    };
  }

  return { ok: true, paidUntil };
}
