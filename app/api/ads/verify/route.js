import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAuthenticatedUser } from "@/lib/server/adminAuth";
import { fetchPaystackTransaction, paystackConfigured } from "@/lib/server/datingPayments";
import { applyAdPayment } from "@/lib/server/adPayments";

export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!paystackConfigured()) {
    return NextResponse.json(
      { error: "Payments are not switched on yet. Please contact support or try again later." },
      { status: 503 }
    );
  }

  const auth = await requireAuthenticatedUser(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const reference = typeof body.reference === "string" ? body.reference.trim() : "";
  const adId = typeof body.adId === "string" ? body.adId.trim() : "";
  if (!reference || reference.length > 100) {
    return NextResponse.json({ error: "Missing Paystack payment reference." }, { status: 400 });
  }

  const transaction = await fetchPaystackTransaction(reference);
  const result = await applyAdPayment(transaction, auth.user.id, adId || null);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 402 });
  }

  for (const path of [
    "/",
    "/marketplace",
    "/food-and-businesses",
    "/services",
    "/events",
    "/people",
    "/communities",
    "/accommodation",
    "/opportunities",
  ]) {
    try {
      revalidatePath(path);
    } catch {}
  }

  return NextResponse.json({
    ok: true,
    alreadyApplied: Boolean(result.alreadyApplied),
    campaign: result.campaign,
  });
}
