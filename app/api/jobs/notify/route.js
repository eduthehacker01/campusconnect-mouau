import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const STATUS_LABELS = {
  submitted: "Submitted",
  reviewed: "Under Review",
  shortlisted: "Shortlisted",
  interview: "Interview Invited",
  hired: "Hired / Selected",
  rejected: "Not Selected",
};

export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const admin = getAdminClient();
    if (!admin) return NextResponse.json({ ok: true, skipped: true });

    const { kind, jobSlug, applicantUserId, applicationId, status } = body || {};

    if (kind === "application_submitted" && jobSlug && applicantUserId) {
      const { data: job } = await admin
        .from("jobs")
        .select("employer_id, title")
        .eq("slug", jobSlug)
        .maybeSingle();

      if (!job?.employer_id || job.employer_id === applicantUserId) {
        return NextResponse.json({ ok: true, skipped: true });
      }

      const { data: actor } = await admin
        .from("profiles")
        .select("full_name, username")
        .eq("id", applicantUserId)
        .maybeSingle();

      const actorName =
        actor?.full_name?.trim() ||
        (actor?.username ? `@${actor.username}` : "A candidate");

      await admin.from("notifications").insert({
        user_id: job.employer_id,
        type: "job_application",
        title: `${actorName} applied for ${job.title || "your job post"}`,
        body: "Open My Job Posts to review their profile and cover note.",
        href: "/dashboard/jobs",
      });

      return NextResponse.json({ ok: true });
    }

    if (kind === "status_updated" && applicationId && status) {
      const { data: app } = await admin
        .from("job_applications")
        .select("user_id, job_title, job_slug")
        .eq("id", applicationId)
        .maybeSingle();

      if (!app?.user_id) {
        return NextResponse.json({ ok: true, skipped: true });
      }

      const label = STATUS_LABELS[status] || status;
      await admin.from("notifications").insert({
        user_id: app.user_id,
        type: "job_application_status",
        title: `Application ${label}: ${app.job_title || "Job Role"}`,
        body: "Tap to view your updated status in My Job Applications.",
        href: "/dashboard/applications",
      });

      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: false }, { status: 400 });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
