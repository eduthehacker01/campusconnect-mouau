import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { logAccountActivity } from "@/lib/data/profileClient";
import { uploadChatMedia } from "@/lib/data/chatMediaClient";
import { slugify } from "@/lib/utils/format";
import { isDeadlineExpired } from "@/lib/utils/contentStatus";

export const JOB_TYPES = [
  "Part-time",
  "Full-time",
  "Remote",
  "Freelance",
  "Temporary",
  "Internship",
];

export const JOB_APPLICATION_STATUS_META = {
  submitted: { label: "Submitted", variant: "brand" },
  reviewed: { label: "Under Review", variant: "subtle" },
  shortlisted: { label: "Shortlisted", variant: "verified" },
  interview: { label: "Interview Invited", variant: "gold" },
  hired: { label: "Hired / Selected", variant: "verified" },
  rejected: { label: "Not Selected", variant: "danger" },
  withdrawn: { label: "Withdrawn", variant: "subtle" },
};

export function getApplicationStatusMeta(status) {
  return (
    JOB_APPLICATION_STATUS_META[String(status || "submitted").toLowerCase()] || {
      label: status || "Submitted",
      variant: "brand",
    }
  );
}

const ALLOWED_RESUME_EXT_RE = /\.(pdf|doc|docx|png|jpg|jpeg|webp)$/i;
const ALLOWED_RESUME_MIMES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/png",
  "image/jpeg",
  "image/webp",
]);
const MAX_RESUME_BYTES = 5 * 1024 * 1024; // 5MB

export async function uploadJobResume(userId, file) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !file) {
    return { url: null, error: "Resume upload requires an active session and file." };
  }

  const mimeOk =
    ALLOWED_RESUME_MIMES.has(file.type) || ALLOWED_RESUME_EXT_RE.test(file.name || "");
  if (!mimeOk) {
    return {
      url: null,
      error: "CV / Resume must be a PDF, DOC, DOCX, JPG, or PNG file.",
    };
  }
  if (file.size > MAX_RESUME_BYTES) {
    return { url: null, error: "CV / Resume file must be smaller than 5MB." };
  }

  const ext = (file.name.split(".").pop() || "pdf")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const path = `${userId}/cv-${unique}.${ext || "pdf"}`;

  const { error: uploadError } = await supabase.storage
    .from("job-resumes")
    .upload(path, file, {
      cacheControl: "31536000",
      upsert: false,
      contentType: file.type || "application/pdf",
    });

  if (!uploadError) {
    const { data } = supabase.storage.from("job-resumes").getPublicUrl(path);
    if (data?.publicUrl) return { url: data.publicUrl, error: null };
  }

  // Fallback to chat-media bucket if job-resumes migration is not yet applied
  const fallback = await uploadChatMedia(userId, file, {
    name: file.name,
    fallbackExt: ext || "pdf",
  });
  if (fallback.url) return { url: fallback.url, error: null };

  return {
    url: null,
    error:
      fallback.error ||
      uploadError?.message ||
      "Failed to upload CV. You can still attach a Google Drive / portfolio link instead.",
  };
}

export async function revalidateJobsCache(slug = "") {
  if (typeof window === "undefined") return;
  try {
    await fetch("/api/jobs/revalidate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug }),
    });
  } catch {
    // Non-blocking cache refresh
  }
}

function notifyJobEvent(payload) {
  if (typeof window === "undefined") return;
  fetch("/api/jobs/notify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }).catch(() => {});
}

function validateJobFields({ title, employerName, jobType, description, deadline }) {
  if (deadline && isDeadlineExpired(String(deadline))) {
    return {
      ok: false,
      error:
        "The application deadline is already in the past. Choose a future date or 'Open until filled'.",
    };
  }

  const cleanTitle = (title || "").trim();
  const cleanEmployer = (employerName || "").trim();
  const cleanDesc = (description || "").trim();

  if (cleanTitle.length < 3) {
    return { ok: false, error: "Job title must be at least 3 characters." };
  }
  if (cleanEmployer.length < 2) {
    return { ok: false, error: "Please enter the employer or business name." };
  }
  if (!JOB_TYPES.includes(jobType)) {
    return { ok: false, error: "Please select a valid job type." };
  }
  if (cleanDesc.length < 15) {
    return {
      ok: false,
      error: "Please provide a role description (at least 15 characters).",
    };
  }
  return { ok: true, cleanTitle, cleanEmployer, cleanDesc };
}

/* =========================== JOB POSTING =========================== */
export async function publishJobListing({
  userId,
  employerName,
  employerVerified = false,
  title,
  jobType,
  campusLocation,
  workHours = "",
  salaryText = "",
  deadline = "",
  description,
  requirementsText = "",
  applicationInstructions = "",
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) {
    return { job: null, error: "Please log in to post a job." };
  }

  const check = validateJobFields({ title, employerName, jobType, description, deadline });
  if (!check.ok) return { job: null, error: check.error };

  const requirements = String(requirementsText || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const uniqueSlug = `${slugify(check.cleanTitle)}-${Date.now().toString(36).slice(-5)}`;

  const { data, error } = await supabase
    .from("jobs")
    .insert({
      slug: uniqueSlug,
      employer_id: userId,
      employer_name: check.cleanEmployer,
      employer_verified: Boolean(employerVerified),
      title: check.cleanTitle,
      job_type: jobType,
      campus_location: (campusLocation || "").trim() || "MOUAU, Umudike",
      work_hours: workHours.trim() || "Flexible",
      salary_text: salaryText.trim() || "Negotiable",
      deadline: deadline.trim() || "Open until filled",
      description: check.cleanDesc,
      requirements,
      application_instructions:
        applicationInstructions.trim() || "Apply directly via MOUAU Connect.",
      status: "published",
    })
    .select()
    .single();

  if (error) return { job: null, error: error.message };

  await revalidateJobsCache(data.slug);
  await logAccountActivity(
    userId,
    "job_posted",
    `Posted job "${check.cleanTitle}" (${jobType})`
  );
  return { job: data, error: null };
}

export async function updatePostedJob({
  jobId,
  userId,
  employerName,
  title,
  jobType,
  campusLocation,
  workHours = "",
  salaryText = "",
  deadline = "",
  description,
  requirementsText = "",
  applicationInstructions = "",
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !jobId || !userId) {
    return { job: null, error: "Invalid job update request." };
  }

  const check = validateJobFields({ title, employerName, jobType, description, deadline });
  if (!check.ok) return { job: null, error: check.error };

  const requirements = String(requirementsText || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const { data, error } = await supabase
    .from("jobs")
    .update({
      employer_name: check.cleanEmployer,
      title: check.cleanTitle,
      job_type: jobType,
      campus_location: (campusLocation || "").trim() || "MOUAU, Umudike",
      work_hours: workHours.trim() || "Flexible",
      salary_text: salaryText.trim() || "Negotiable",
      deadline: deadline.trim() || "Open until filled",
      description: check.cleanDesc,
      requirements,
      application_instructions:
        applicationInstructions.trim() || "Apply directly via MOUAU Connect.",
    })
    .eq("id", jobId)
    .eq("employer_id", userId)
    .select()
    .single();

  if (error) return { job: null, error: error.message };

  await revalidateJobsCache(data.slug);
  await logAccountActivity(
    userId,
    "job_updated",
    `Updated job listing "${check.cleanTitle}"`
  );
  return { job: data, error: null };
}

export async function togglePostedJobStatus(jobId, userId, nextStatus) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !jobId || !userId) return { job: null, error: "Invalid request." };
  if (!["published", "closed"].includes(nextStatus)) {
    return { job: null, error: "Unsupported job status." };
  }

  const { data, error } = await supabase
    .from("jobs")
    .update({ status: nextStatus })
    .eq("id", jobId)
    .eq("employer_id", userId)
    .select()
    .single();

  if (error) return { job: null, error: error.message };

  await revalidateJobsCache(data.slug);
  await logAccountActivity(
    userId,
    nextStatus === "closed" ? "job_closed" : "job_reopened",
    `${nextStatus === "closed" ? "Closed" : "Reopened"} job "${data.title}"`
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

export async function deletePostedJob(jobId, userId, jobSlug = "") {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !jobId || !userId) return { error: "Invalid request." };
  const { error } = await supabase
    .from("jobs")
    .delete()
    .eq("id", jobId)
    .eq("employer_id", userId);
  if (!error) {
    await revalidateJobsCache(jobSlug);
  }
  return { error: error?.message || null };
}

/* =========================== EMPLOYER APPLICANT MANAGEMENT =========================== */
export async function fetchEmployerJobApplicants(employerUserId, jobSlugs = []) {
  const supabase = getSupabaseBrowserClient();
  const slugs = Array.isArray(jobSlugs) ? jobSlugs.filter(Boolean) : [jobSlugs].filter(Boolean);
  if (!supabase || !employerUserId || slugs.length === 0) return [];

  const { data, error } = await supabase
    .from("job_applications")
    .select("*")
    .in("job_slug", slugs)
    .order("created_at", { ascending: false });

  if (error || !Array.isArray(data)) return [];
  return data;
}

export async function updateJobApplicationStatus({
  applicationId,
  status,
  employerNote = "",
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !applicationId) {
    return { application: null, error: "Invalid application update request." };
  }
  const cleanStatus = String(status || "").trim().toLowerCase();
  if (!JOB_APPLICATION_STATUS_META[cleanStatus]) {
    return { application: null, error: "Unsupported application status." };
  }

  const basePayload = { status: cleanStatus };
  const trimmedNote = String(employerNote || "").trim().slice(0, 500);

  let { data, error } = await supabase
    .from("job_applications")
    .update({
      ...basePayload,
      employer_note: trimmedNote || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", applicationId)
    .select()
    .single();

  if (error && /employer_note|updated_at|PGRST204|42703/i.test(error.message || "")) {
    const retry = await supabase
      .from("job_applications")
      .update(basePayload)
      .eq("id", applicationId)
      .select()
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    if (/check|23514/i.test(error.message || "")) {
      return {
        application: null,
        error:
          "Database migration 028_jobs_employer_workflows_and_cv.sql is required for this status. Please run it in Supabase SQL Editor.",
      };
    }
    if (/policy|42501|0 rows/i.test(error.message || "")) {
      return {
        application: null,
        error:
          "Permission denied by database RLS. Run migration 028_jobs_employer_workflows_and_cv.sql so employers can update applicant status.",
      };
    }
    return { application: null, error: error.message };
  }

  if (data) {
    notifyJobEvent({
      kind: "status_updated",
      applicationId: data.id,
      status: cleanStatus,
    });
  }

  return { application: data, error: null };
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
  cvFile = null,
  coverNote,
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) {
    return { application: null, error: "Please log in to submit your application." };
  }

  const cleanPhone = (applicantPhone || "").trim();
  if (cleanPhone && !/^[+\d\s()-]{7,20}$/.test(cleanPhone)) {
    return {
      application: null,
      error: "Please enter a valid phone / WhatsApp number (e.g. 0803 123 4567).",
    };
  }

  const cleanPortfolio = (portfolioUrl || "").trim();
  if (cleanPortfolio) {
    try {
      const parsed = new URL(cleanPortfolio);
      if (!["http:", "https:"].includes(parsed.protocol)) {
        return {
          application: null,
          error: "Portfolio / CV link must start with https:// or http://.",
        };
      }
    } catch {
      return {
        application: null,
        error: "Please enter a valid URL starting with https:// or http://.",
      };
    }
  }

  const cleanNote = (coverNote || "").trim();
  if (cleanNote.length < 15) {
    return {
      application: null,
      error: "Please write a brief cover note (at least 15 characters).",
    };
  }

  let cvUrl = null;
  if (cvFile) {
    const { url, error: uploadErr } = await uploadJobResume(userId, cvFile);
    if (uploadErr) {
      return { application: null, error: uploadErr };
    }
    cvUrl = url;
  }

  const baseRow = {
    user_id: userId,
    job_slug: jobSlug,
    job_title: jobTitle,
    employer_name: employerName || "",
    campus_location: campusLocation || "MOUAU, Umudike",
    applicant_name: applicantName || "MOUAU Member",
    applicant_email: applicantEmail || "",
    applicant_phone: cleanPhone || null,
    portfolio_url: cleanPortfolio || null,
    cover_note: cleanNote,
    status: "submitted",
  };

  let { data, error } = await supabase
    .from("job_applications")
    .insert(cvUrl ? { ...baseRow, cv_url: cvUrl } : baseRow)
    .select()
    .single();

  if (error && cvUrl && /cv_url|PGRST204|42703/i.test(error.message || "")) {
    const retry = await supabase
      .from("job_applications")
      .insert({
        ...baseRow,
        portfolio_url: cleanPortfolio || cvUrl,
      })
      .select()
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    if (/duplicate key/i.test(error.message)) {
      return { application: null, error: "You have already applied for this role." };
    }
    return { application: null, error: error.message };
  }

  notifyJobEvent({
    kind: "application_submitted",
    jobSlug,
    applicantUserId: userId,
  });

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
