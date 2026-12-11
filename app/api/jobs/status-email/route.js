import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://campusconnect-mouau.vercel.app"
).replace(/\/$/, "");

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildEmail(c) {
  const name = (c.applicant_name || "").trim() || "there";
  const job = c.job_title || "your application";
  const employer = c.employer_name || "the employer";
  const link = `${SITE_URL}/dashboard/applications?app=${c.application_id}`;
  const note = (c.message || "").trim();

  const statusLine = {
    submitted: `We have received your application for ${job} at ${employer}.`,
    under_review: `Your application for ${job} at ${employer} is now under review.`,
    shortlisted: `Good news! You've been shortlisted for ${job} at ${employer}.`,
    selected: `Your application for ${job} at ${employer} has been updated to Selected.`,
    not_selected: `Your application for ${job} at ${employer} has been updated. Unfortunately, you were not selected this time.`,
  };

  let subject;
  let intro;
  if (!c.status_changed) {
    subject = `New message about your application for ${job}`;
    intro = `${employer} sent you a message about your application for ${job}.`;
  } else {
    intro = statusLine[c.status] || `Your application for ${job} was updated.`;
    subject =
      {
        submitted: `We received your application for ${job}`,
        under_review: `Your application for ${job} is under review`,
        shortlisted: `You've been shortlisted for ${job}`,
        selected: `Congratulations! You've been selected for ${job}`,
        not_selected: `Update on your application for ${job}`,
      }[c.status] || `Update on your application for ${job}`;
  }

  const congrats = c.status_changed && c.status === "selected" ? "Congratulations!" : "";
  const closing =
    "You can sign in to MOUAU Connect to view your application and any further instructions.";

  const text = [
    `Hello ${name},`,
    "",
    congrats,
    intro,
    note ? `\nMessage from ${employer}:\n"${note}"` : "",
    "",
    closing,
    link,
    "",
    "Regards,",
    "MOUAU Connect",
  ]
    .filter((line, i, arr) => !(line === "" && arr[i - 1] === ""))
    .join("\n");

  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#10201a;line-height:1.55">
<p>Hello ${esc(name)},</p>
${congrats ? `<p><strong>${congrats}</strong></p>` : ""}
<p>${esc(intro)}</p>
${note ? `<blockquote style="margin:12px 0;padding:10px 14px;background:#f1f7f3;border-left:3px solid #1f9d3a"><strong>Message from ${esc(employer)}:</strong><br>${esc(note).replace(/\n/g, "<br>")}</blockquote>` : ""}
<p>${esc(closing)}</p>
<p><a href="${esc(link)}" style="display:inline-block;background:#1f9d3a;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">View my application</a></p>
<p>Regards,<br>MOUAU Connect</p>
</div>`;

  return { subject, text, html };
}

export async function POST(req) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const auth = req.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";

  if (!url || !anon || !token) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const eventId = typeof body?.eventId === "string" ? body.eventId : "";
  if (!/^[0-9a-f-]{36}$/i.test(eventId)) {
    return NextResponse.json({ ok: false, error: "Invalid event" }, { status: 400 });
  }

  // Runs as the signed-in user, so row-level security and the function's own
  // authorisation checks decide whether this email may be sent.
  const supabase = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: claim, error: claimError } = await supabase.rpc("claim_job_email", {
    p_event_id: eventId,
  });
  if (claimError) {
    const status = /not authorised|42501/i.test(claimError.message) ? 403 : 400;
    return NextResponse.json({ ok: false, error: claimError.message }, { status });
  }
  if (!claim?.send) {
    return NextResponse.json({ ok: true, sent: false, reason: claim?.reason || "skipped" });
  }

  const finish = (status, extra = {}) =>
    supabase.rpc("finish_job_email", {
      p_event_id: eventId,
      p_status: status,
      p_subject: extra.subject ?? null,
      p_provider_id: extra.providerId ?? null,
      p_error: extra.error ?? null,
    });

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) {
    await finish("failed", { error: "Email provider not configured (RESEND_API_KEY / EMAIL_FROM)" });
    return NextResponse.json({
      ok: false,
      sent: false,
      error: "Email provider is not configured on the server.",
    });
  }

  const { subject, text, html } = buildEmail(claim);

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `job-email-${eventId}`,
      },
      body: JSON.stringify({ from, to: [claim.recipient], subject, text, html }),
    });
    const payload = await res.json().catch(() => ({}));

    if (!res.ok) {
      const reason = payload?.message || payload?.error || `Provider returned ${res.status}`;
      await finish("failed", { subject, error: String(reason) });
      return NextResponse.json({ ok: false, sent: false, error: "Email provider rejected the message." });
    }

    await finish("sent", { subject, providerId: payload?.id || null });
    return NextResponse.json({ ok: true, sent: true });
  } catch (err) {
    await finish("failed", { subject, error: String(err?.message || err) });
    return NextResponse.json({ ok: false, sent: false, error: "Email provider could not be reached." });
  }
}
