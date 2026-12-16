import { getServiceClient } from "@/lib/server/datingPayments";
import {
  calculateCampaignCostNgn,
  normalizeAdSettings,
} from "@/lib/constants/advertising";

/**
 * Verifies and records a Paystack advertising campaign payment on the server.
 * Automatically activates paid campaigns (`active` if starting now, `approved` if scheduled).
 */
export async function applyAdPayment(transaction, expectedUserId = null, expectedAdId = null) {
  const service = getServiceClient();
  if (!service) {
    return { ok: false, error: "Server is not configured for payments." };
  }
  if (!transaction) {
    return { ok: false, error: "Payment transaction could not be verified with Paystack." };
  }

  if (transaction.status !== "success") {
    return { ok: false, error: "Payment was not completed successfully." };
  }
  if (transaction.currency && transaction.currency !== "NGN") {
    return { ok: false, error: "Unexpected payment currency." };
  }

  const userId = transaction?.metadata?.user_id;
  const adId = transaction?.metadata?.ad_id || expectedAdId;
  if (!userId || !adId) {
    return { ok: false, error: "Payment metadata is missing campaign or account details." };
  }
  if (expectedUserId && expectedUserId !== userId) {
    return { ok: false, error: "This payment belongs to a different account." };
  }
  if (expectedAdId && expectedAdId !== adId) {
    return { ok: false, error: "This payment reference is for a different campaign." };
  }

  const reference = String(transaction.reference || "").trim();
  if (!reference) {
    return { ok: false, error: "Missing Paystack reference." };
  }

  // Idempotent lookup
  const { data: existingPayment } = await service
    .from("ad_payments")
    .select("reference, ad_id, advertiser_id, amount_kobo")
    .eq("reference", reference)
    .maybeSingle();

  const { data: adRow, error: adErr } = await service
    .from("advertisements")
    .select("*")
    .eq("id", adId)
    .maybeSingle();

  if (adErr || !adRow) {
    return { ok: false, error: "Campaign could not be found." };
  }
  if (adRow.advertiser_id !== userId) {
    return { ok: false, error: "Campaign does not belong to this advertiser." };
  }

  if (existingPayment) {
    return { ok: true, alreadyApplied: true, campaign: adRow };
  }

  // Authoritative server-side price lookup from centralized ad_settings
  const { data: rawSettings } = await service
    .from("ad_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();
  const settings = normalizeAdSettings(rawSettings);
  const expectedCostNgn = calculateCampaignCostNgn(adRow.format, adRow.duration_days, settings);
  const expectedKobo = expectedCostNgn * 100;

  if (Number(transaction.amount) < expectedKobo) {
    return {
      ok: false,
      error: `Payment amount (₦${Math.round(Number(transaction.amount) / 100).toLocaleString("en-NG")}) is less than the required ₦${expectedCostNgn.toLocaleString("en-NG")}.`,
    };
  }

  const { error: payInsertErr } = await service.from("ad_payments").insert({
    reference,
    ad_id: adRow.id,
    advertiser_id: userId,
    amount_kobo: Number(transaction.amount),
    status: "success",
  });

  if (payInsertErr) {
    if (payInsertErr.code === "23505") {
      return { ok: true, alreadyApplied: true, campaign: adRow };
    }
    return {
      ok: false,
      error: `Could not record payment (${payInsertErr.code || "db"}: ${payInsertErr.message}).`,
    };
  }

  const startMs = new Date(adRow.starts_at).getTime();
  const safeStart = Number.isFinite(startMs) && startMs > Date.now()
    ? new Date(startMs)
    : new Date();
  const safeExpiry = new Date(
    safeStart.getTime() + Math.max(1, Number(adRow.duration_days || 1)) * 86_400_000
  );

  // Paid campaigns are automatically approved and go live immediately (or scheduled if future start)
  const nextStatus =
    adRow.status === "paused"
      ? "paused"
      : safeStart.getTime() <= Date.now()
      ? "active"
      : "approved";

  const { data: updated, error: updateErr } = await service
    .from("advertisements")
    .update({
      payment_reference: reference,
      amount_ngn: expectedCostNgn,
      status: nextStatus,
      rejection_reason: null,
      reviewed_at: new Date().toISOString(),
      starts_at: safeStart.toISOString(),
      expires_at: safeExpiry.toISOString(),
    })
    .eq("id", adRow.id)
    .select("*")
    .single();

  if (updateErr) {
    return { ok: false, error: `Payment recorded, but campaign update failed: ${updateErr.message}` };
  }

  return { ok: true, campaign: updated };
}
