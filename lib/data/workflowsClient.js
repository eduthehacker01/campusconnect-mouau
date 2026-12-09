import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { logAccountActivity } from "@/lib/data/profileClient";
import { slugify } from "@/lib/utils/format";

/* =========================== JOB POSTING =========================== */
export async function publishJobListing({
  userId,
  employerName,
  employerVerified = false,
  title,
  jobType,
  campusLocation,
  workHours,
  salaryText,
  deadline,
  description,
  requirementsText = "",
  applicationInstructions = "",
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) {
    return { job: null, error: "Please log in to post a job." };
  }

  const cleanTitle = title.trim();
  const cleanEmployer = employerName.trim();
  const cleanDesc = description.trim();

  if (cleanTitle.length < 3) {
    return { job: null, error: "Job title must be at least 3 characters." };
  }
  if (cleanEmployer.length < 2) {
    return { job: null, error: "Please enter the employer or business name." };
  }
  if (cleanDesc.length < 15) {
    return { job: null, error: "Please provide a role description (at least 15 characters)." };
  }

  const requirements = requirementsText
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const uniqueSlug = `${slugify(cleanTitle)}-${Date.now().toString(36).slice(-5)}`;

  const { data, error } = await supabase
    .from("jobs")
    .insert({
      slug: uniqueSlug,
      employer_id: userId,
      employer_name: cleanEmployer,
      employer_verified: Boolean(employerVerified),
      title: cleanTitle,
      job_type: jobType,
      campus_location: campusLocation || "MOUAU, Umudike",
      work_hours: workHours.trim() || "Flexible",
      salary_text: salaryText.trim() || "Negotiable",
      deadline: deadline.trim() || "Open until filled",
      description: cleanDesc,
      requirements,
      application_instructions:
        applicationInstructions.trim() || "Apply directly via MOUAU Connect.",
      status: "published",
    })
    .select()
    .single();

  if (error) return { job: null, error: error.message };

  await logAccountActivity(
    userId,
    "job_posted",
    `Posted job "${cleanTitle}" (${jobType})`
  );
  return { job: data, error: null };
}

export async function fetchOwnPostedJobs(userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return [];
  const { data, error } = await supabase
    .from("jobs")
    .select("*")
    .eq("employer_id", userId)
    .order("created_at", { ascending: false });
  return error || !Array.isArray(data) ? [] : data;
}

export async function deletePostedJob(jobId, userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !jobId || !userId) return { error: "Invalid request." };
  const { error } = await supabase
    .from("jobs")
    .delete()
    .eq("id", jobId)
    .eq("employer_id", userId);
  return { error: error?.message || null };
}

/* =========================== JOB APPLICATIONS =========================== */
export async function getJobApplicationState(userId, jobSlug) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !jobSlug) return null;
  const { data } = await supabase
    .from("job_applications")
    .select("*")
    .eq("user_id", userId)
    .eq("job_slug", jobSlug)
    .maybeSingle();
  return data || null;
}

export async function submitJobApplication({
  userId,
  jobSlug,
  jobTitle,
  employerName,
  campusLocation,
  applicantName,
  applicantEmail,
  applicantPhone,
  portfolioUrl,
  coverNote,
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) {
    return { application: null, error: "Please log in to submit your application." };
  }
  const cleanNote = coverNote.trim();
  if (cleanNote.length < 15) {
    return {
      application: null,
      error: "Please write a brief cover note (at least 15 characters).",
    };
  }

  const { data, error } = await supabase
    .from("job_applications")
    .insert({
      user_id: userId,
      job_slug: jobSlug,
      job_title: jobTitle,
      employer_name: employerName || "",
      campus_location: campusLocation || "MOUAU, Umudike",
      applicant_name: applicantName || "MOUAU Member",
      applicant_email: applicantEmail || "",
      applicant_phone: applicantPhone?.trim() || null,
      portfolio_url: portfolioUrl?.trim() || null,
      cover_note: cleanNote,
      status: "submitted",
    })
    .select()
    .single();

  if (error) {
    if (/duplicate key/i.test(error.message)) {
      return { application: null, error: "You have already applied for this role." };
    }
    return { application: null, error: error.message };
  }

  await logAccountActivity(
    userId,
    "job_applied",
    `Applied for ${jobTitle} at ${employerName || "Employer"}`
  );
  return { application: data, error: null };
}

export async function fetchOwnJobApplications(userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return [];
  const { data, error } = await supabase
    .from("job_applications")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  return error || !Array.isArray(data) ? [] : data;
}

export async function withdrawJobApplication(applicationId, userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !applicationId || !userId) return { error: "Invalid request." };
  const { error } = await supabase
    .from("job_applications")
    .delete()
    .eq("id", applicationId)
    .eq("user_id", userId);
  return { error: error?.message || null };
}

/* =========================== EVENT RSVPS =========================== */
export async function getEventRsvpState(userId, eventSlug) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !eventSlug) {
    return { status: null, extraGoing: 0, extraInterested: 0 };
  }

  const [{ count: goingCount }, { count: interestedCount }] = await Promise.all([
    supabase
      .from("event_rsvps")
      .select("*", { count: "exact", head: true })
      .eq("event_slug", eventSlug)
      .eq("status", "going"),
    supabase
      .from("event_rsvps")
      .select("*", { count: "exact", head: true })
      .eq("event_slug", eventSlug)
      .eq("status", "interested"),
  ]);

  let status = null;
  if (userId) {
    const { data } = await supabase
      .from("event_rsvps")
      .select("status")
      .eq("user_id", userId)
      .eq("event_slug", eventSlug)
      .maybeSingle();
    status = data?.status || null;
  }

  return {
    status,
    extraGoing: goingCount || 0,
    extraInterested: interestedCount || 0,
  };
}

export async function setEventRsvp({
  userId,
  eventSlug,
  eventTitle,
  eventDateLabel,
  eventVenue,
  targetStatus, // 'going' | 'interested'
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !eventSlug) {
    return { status: null, error: "Please log in to RSVP." };
  }

  const { data: existing } = await supabase
    .from("event_rsvps")
    .select("id, status")
    .eq("user_id", userId)
    .eq("event_slug", eventSlug)
    .maybeSingle();

  // Clicking the same active status toggles it off
  if (existing && existing.status === targetStatus) {
    const { error } = await supabase
      .from("event_rsvps")
      .delete()
      .eq("id", existing.id);
    if (error) return { status: existing.status, error: error.message };
    return { status: null, error: null };
  }

  if (existing) {
    const { error } = await supabase
      .from("event_rsvps")
      .update({ status: targetStatus })
      .eq("id", existing.id);
    if (error) return { status: existing.status, error: error.message };
    try {
      await fetch("/api/events/rsvp-notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventSlug, rsvpUserId: userId, rsvpStatus: targetStatus }),
      });
    } catch {}
    return { status: targetStatus, error: null };
  }

  const { error } = await supabase.from("event_rsvps").insert({
    user_id: userId,
    event_slug: eventSlug,
    event_title: eventTitle,
    event_date_label: eventDateLabel || "",
    event_venue: eventVenue || "",
    status: targetStatus,
  });
  if (error) return { status: null, error: error.message };

  try {
    await fetch("/api/events/rsvp-notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventSlug, rsvpUserId: userId, rsvpStatus: targetStatus }),
    });
  } catch {}

  await logAccountActivity(
    userId,
    "event_rsvp",
    `Marked "${eventTitle}" as ${targetStatus === "going" ? "Going" : "Interested"}`
  );
  return { status: targetStatus, error: null };
}

export async function fetchOwnEventRsvps(userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return [];
  const { data, error } = await supabase
    .from("event_rsvps")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  return error || !Array.isArray(data) ? [] : data;
}
