import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  applyDatingPayment,
  fetchPaystackTransaction,
  paystackConfigured,
} from "@/lib/server/datingPayments";
import { applyMarketplacePayment } from "@/lib/server/marketplacePayments";
import { applyAdPayment } from "@/lib/server/adPayments";

export const dynamic = "force-dynamic";

// Paystack calls this URL after every successful charge, even if the user
// closed the browser before returning to the site. Set it in the Paystack
// dashboard: Settings -> API Keys & Webhooks -> Live/Test Webhook URL.
export async function POST(request) {
  if (!paystackConfigured()) {
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }

  const raw = await request.text();
  const signature = request.headers.get("x-paystack-signature") || "";
  const expected = crypto
    .createHmac("sha512", process.env.PAYSTACK_SECRET_KEY)
    .update(raw)
    .digest("hex");

  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Bad payload" }, { status: 400 });
  }

  if (event?.event === "charge.success" && event?.data?.reference) {
    // Re-verify with Paystack instead of trusting the payload alone.
    const transaction = await fetchPaystackTransaction(event.data.reference);
    if (transaction?.metadata?.product === "mouau-connect-marketplace-listing") {
      await applyMarketplacePayment(transaction);
    } else if (transaction?.metadata?.product === "mouau-connect-advertising") {
      await applyAdPayment(transaction);
    } else {
      await applyDatingPayment(transaction);
    }
  }

  return NextResponse.json({ received: true });
}
