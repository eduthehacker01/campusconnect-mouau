import { MARKETPLACE_LISTING_FEE_KOBO } from "@/lib/constants/marketplace";
import { getServiceClient } from "@/lib/server/datingPayments";

/**
 * Grants 1 marketplace listing credit for a Paystack transaction verified on the server.
 * Idempotent: each Paystack reference can only grant credit once.
 */
export async function applyMarketplacePayment(transaction, expectedUserId = null) {
  const service = getServiceClient();
  if (!service) {
    return { ok: false, error: "Server is not configured for payments." };
  }
  if (!transaction) {
    return { ok: false, error: "Payment could not be verified." };
  }

  const userId = transaction?.metadata?.user_id;
  if (transaction.status !== "success") {
    return { ok: false, error: "Payment was not successful." };
  }
  if (transaction.currency && transaction.currency !== "NGN") {
    return { ok: false, error: "Unexpected payment currency." };
  }
  if (Number(transaction.amount) < MARKETPLACE_LISTING_FEE_KOBO) {
    return { ok: false, error: "Payment amount is lower than the listing fee." };
  }
  if (!userId) {
    return { ok: false, error: "Payment is missing account details." };
  }
  if (expectedUserId && expectedUserId !== userId) {
    return { ok: false, error: "This payment belongs to a different account." };
  }

  const reference = transaction.reference;

  const { data: existingPayment } = await service
    .from("marketplace_payments")
    .select("reference, user_id")
    .eq("reference", reference)
    .maybeSingle();

  if (existingPayment) {
    const { data: credits } = await service
      .from("marketplace_listing_credits")
      .select("credits_remaining")
      .eq("user_id", userId)
      .maybeSingle();
    return {
      ok: true,
      alreadyApplied: true,
      creditsRemaining: credits?.credits_remaining || 0,
    };
  }

  const { error: payErr } = await service.from("marketplace_payments").insert({
    reference,
    user_id: userId,
    amount_kobo: Number(transaction.amount),
    status: "success",
  });

  if (payErr) {
    if (payErr.code === "23505") {
      const { data: credits } = await service
        .from("marketplace_listing_credits")
        .select("credits_remaining")
        .eq("user_id", userId)
        .maybeSingle();
      return {
        ok: true,
        alreadyApplied: true,
        creditsRemaining: credits?.credits_remaining || 0,
      };
    }
    return {
      ok: false,
      error: `Could not record payment (${payErr.code || "db"}: ${payErr.message}).`,
    };
  }

  const { data: current } = await service
    .from("marketplace_listing_credits")
    .select("credits_remaining")
    .eq("user_id", userId)
    .maybeSingle();

  const nextCredits = Math.max(0, Number(current?.credits_remaining || 0)) + 1;

  const { error: creditErr } = await service
    .from("marketplace_listing_credits")
    .upsert(
      {
        user_id: userId,
        credits_remaining: nextCredits,
        last_reference: reference,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

  if (creditErr) {
    return {
      ok: false,
      error: `Could not add listing credit (${creditErr.code || "db"}: ${creditErr.message}).`,
    };
  }

  return { ok: true, creditsRemaining: nextCredits };
}
