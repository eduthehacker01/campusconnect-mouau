import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import {
  fetchPaystackTransaction,
  paystackConfigured,
} from "@/lib/server/datingPayments";
import { applyMarketplacePayment } from "@/lib/server/marketplacePayments";

export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!paystackConfigured()) {
    return NextResponse.json(
      { error: "Payments are not switched on yet. Please try again later." },
      { status: 503 }
    );
  }

  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) {
    return NextResponse.json({ error: "Please log in first." }, { status: 401 });
  }

  const anon = getSupabaseServerClient();
  const { data: userData, error: userErr } = await anon.auth.getUser(token);
  if (userErr || !userData?.user) {
    return NextResponse.json(
      { error: "Your session has expired. Log in again." },
      { status: 401 }
    );
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const reference =
    typeof body.reference === "string" ? body.reference.trim() : "";
  if (!reference || reference.length > 100) {
    return NextResponse.json(
      { error: "Missing payment reference." },
      { status: 400 }
    );
  }

  const transaction = await fetchPaystackTransaction(reference);
  const result = await applyMarketplacePayment(transaction, userData.user.id);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 402 });
  }

  return NextResponse.json({
    ok: true,
    creditsRemaining: result.creditsRemaining,
  });
}
