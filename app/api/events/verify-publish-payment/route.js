import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { fetchPaystackTransaction, getServiceClient, paystackConfigured } from "@/lib/server/datingPayments";
import { EVENT_PUBLISH_FEE_NGN, IS_EVENT_PUBLISHING_PAID } from "@/lib/constants/publishingPlan";

export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!IS_EVENT_PUBLISHING_PAID) {
    return NextResponse.json(
      { ok: false, error: "Publishing events is currently free; paid event checkout is disabled." },
      { status: 410 }
    );
  }
  if (!paystackConfigured()) return NextResponse.json({ error: "Payments are not available right now." }, { status: 503 });
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ error: "Please log in first." }, { status: 401 });
  const authClient = getSupabaseServerClient();
  if (!authClient) return NextResponse.json({ error: "Authentication is not configured." }, { status: 503 });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData?.user) return NextResponse.json({ error: "Your session has expired. Log in again." }, { status: 401 });

  let body;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const reference = typeof body?.reference === "string" ? body.reference.trim() : "";
  if (!reference || reference.length > 100) return NextResponse.json({ error: "Missing payment reference." }, { status: 400 });

  const service = getServiceClient();
  const { data: prior } = await service.from("listing_passes").select("user_id, listing_type").eq("reference", reference).eq("listing_type", "event").maybeSingle();
  if (prior) {
    if (prior.user_id !== authData.user.id) return NextResponse.json({ error: "This payment belongs to another account." }, { status: 403 });
    return NextResponse.json({ ok: true, alreadyApplied: true });
  }

  const transaction = await fetchPaystackTransaction(reference);
  if (!transaction) return NextResponse.json({ code: "payment_not_found", error: "Payment is not visible for verification yet. Retry with the same reference." }, { status: 409 });
  if (transaction.status !== "success") {
    const failed = ["failed", "abandoned", "reversed"].includes(String(transaction.status).toLowerCase());
    return NextResponse.json({ code: failed ? "payment_failed" : "payment_pending", error: failed ? "This payment did not complete successfully." : "Payment is still processing. Retry with the same reference." }, { status: failed ? 402 : 409 });
  }
  if (transaction.currency !== "NGN" || Number(transaction.amount) !== EVENT_PUBLISH_FEE_NGN * 100) return NextResponse.json({ code: "payment_mismatch", error: "Payment amount or currency does not match the event publishing fee." }, { status: 402 });
  if (transaction.metadata?.user_id !== authData.user.id || transaction.metadata?.listing_type !== "event") return NextResponse.json({ error: "This payment is not linked to your account and an event publication." }, { status: 403 });

  const { error } = await service.from("listing_passes").insert({
    user_id: authData.user.id,
    listing_type: "event",
    amount_ngn: EVENT_PUBLISH_FEE_NGN,
    reference,
  });
  if (error) {
    if (error.code === "23505") return NextResponse.json({ ok: true, alreadyApplied: true });
    return NextResponse.json({ error: "Payment was verified but could not be recorded. Please retry verification with the same reference." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
