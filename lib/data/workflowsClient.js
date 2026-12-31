import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { logAccountActivity } from "@/lib/data/profileClient";
import {
  buildJobStoredDescription,
  extractJobExtras,
  formatNairaText,
  normalizeExternalHttpUrl,
  slugify,
} from "@/lib/utils/format";
import { isDeadlineExpired } from "@/lib/utils/contentStatus";

export const JOB_TYPES = [
  "SIWES / Internship",
  "Part-time",
  "Remote",
  "On-campus",
  "Quick Gigs",
  "Full-time",
];

const ALL_ACCEPTED_JOB_TYPES = new Set([
  ...JOB_TYPES,
  "Internship",
  "Freelance",
  "Temporary",
]);

export const JOB_APPLICATION_STATUS_META = {
  submitted: { label: "Submitted", variant: "brand" },
  under_review: { label: "Under Review", variant: "subtle" },
  shortlisted: { label: "Shortlisted", variant: "verified" },
  selected: { label: "Selected / Hired", variant: "verified" },
  not_selected: { label: "Not Selected", variant: "danger" },
  withdrawn: { label: "Withdrawn", variant: "subtle" },
};

// Statuses written before migration 029 -> current names (read-only safety net)
const LEGACY_STATUS_MAP = {
  reviewed: "under_review",
  interview: "shortlisted",
  hired: "selected",
  rejected: "not_selected",
};

export function normalizeApplicationStatus(status) {
  const key = String(status || "submitted").toLowerCase();
  return LEGACY_STATUS_MAP[key] || key;
}

export function getApplicationStatusMeta(status) {
  const key = normalizeApplicationStatus(status);
  return (
    JOB_APPLICATION_STATUS_META[key] || {
      label: status || "Submitted",
      variant: "brand",
    }
  );
}

/** Single source of truth for dashboard counters (applicant + employer). */
export function countApplicationStatuses(applications = []) {
  const counts = {
    total: 0,
    submitted: 0,
    in_progress: 0,
    selected: 0,
    not_selected: 0,
    withdrawn: 0,
  };
  for (const app of applications) {
    counts.total += 1;
    const s = normalizeApplicationStatus(app.status);
    if (s === "submitted") counts.submitted += 1;
    else if (s === "under_review" || s === "shortlisted") counts.in_progress += 1;
    else if (s === "selected") counts.selected += 1;
    else if (s === "not_selected") counts.not_selected += 1;
    else if (s === "withdrawn") counts.withdrawn += 1;
  }
  return counts;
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

  // CVs live in a PRIVATE bucket and are only opened through short-lived signed URLs.
  if (!uploadError) return { path, url: null, error: null };

  return {
    path: null,
    url: null,
    error:
      uploadError?.message ||
      "Failed to upload CV. You can still attach a Google Drive / portfolio link instead.",
  };
}

/** Returns a short-lived signed URL for an application CV (applicant or job owner only). */
export async function getJobResumeSignedUrl(application) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !application) return { url: null, error: "CV not available." };

  let path = application.cv_path || "";
  if (!path && application.cv_url) {
    const match = String(application.cv_url).match(/\/job-resumes\/([^?]+)/);
    if (match) path = decodeURIComponent(match[1]);
    else return { url: application.cv_url, error: null }; // legacy non-bucket link
  }
  if (!path) return { url: null, error: "No CV was uploaded." };

  const { data, error } = await supabase.storage
    .from("job-resumes")
    .createSignedUrl(path, 300);
  if (error || !data?.signedUrl) {
    return { url: null, error: error?.message || "You do not have access to this CV." };
  }
  return { url: data.signedUrl, error: null };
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

/**
 * Asks the server to email the applicant for a history event. The server
 * verifies the caller, deduplicates per event and records delivery failures.
 * Returns { sent, error } so the UI never claims an email went out when it did not.
 */
export async function sendJobApplicationEmail(eventId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !eventId) return { sent: false, error: null };
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) return { sent: false, error: "Not signed in." };
    const res = await fetch("/api/jobs/status-email", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ eventId }),
    });
    const payload = await res.json().catch(() => ({}));
    if (payload?.sent) return { sent: true, error: null };
    if (payload?.ok && payload?.reason) return { sent: false, error: null };
    return { sent: false, error: payload?.error || "Email could not be sent." };
  } catch {
    return { sent: false, error: "Email could not be sent." };
  }
}

function validateJobFields({
  title,
  employerName,
  jobType,
  description,
  deadline,
  salaryText,
  externalApplyUrl = "",
}) {
  if (deadline && isDeadlineExpired(String(deadline))) {
    return {
      ok: false,
      error:
        "The application deadline is already in the past. Choose a future date or 'Open until filled'.",
    };
  }

  const cleanTitle = (title || "").trim();
  const cleanEmployer = (employerName || "").trim();
  const cleanJobType = String(jobType || "").trim().slice(0, 60);
  const cleanDesc = (description || "").trim();
  const rawSalary = (salaryText || "").trim();
  const rawApplyUrl = String(externalApplyUrl || "").trim();
  let cleanApplyUrl = "";
  if (rawApplyUrl) {
    const normalized = normalizeExternalHttpUrl(rawApplyUrl);
    if (!normalized) {
      return {
        ok: false,
        error: "Enter a valid application link (e.g. https://mouaucareer.com/).",
      };
    }
    cleanApplyUrl = normalized;
  }

  const cleanSalary = rawSalary || (cleanApplyUrl ? "See external link" : "Negotiable");

  if (cleanTitle.length < 3) {
    return { ok: false, error: "Job title must be at least 3 characters." };
  }
  if (cleanEmployer.length < 2) {
    return { ok: false, error: "Please enter the employer or business name." };
  }
  if (cleanJobType.length < 2) {
    return { ok: false, error: "Please enter a valid job type." };
  }
  if (cleanDesc.length < 15) {
    return {
      ok: false,
      error: "Please provide a role description (at least 15 characters).",
    };
  }
  return {
    ok: true,
    cleanTitle,
    cleanEmployer,
    cleanJobType,
    cleanDesc,
    cleanSalary,
    cleanApplyUrl,
  };
}

function mapToLegacyJobType(raw) {
  const lower = String(raw || "").toLowerCase();
  if (lower.includes("part")) return "Part-time";
  if (lower.includes("full")) return "Full-time";
  if (lower.includes("remote")) return "Remote";
  if (lower.includes("intern") || lower.includes("siwes")) return "Internship";
  if (lower.includes("gig") || lower.includes("freelance")) return "Freelance";
  return "Temporary";
}

export async function saveProfileDefaultCv(userId, file) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !file) {
    return { path: null, name: null, error: "Please choose a CV file to save." };
  }
  const { path, error: uploadError } = await uploadJobResume(userId, file);
  if (uploadError || !path) {
    return { path: null, name: null, error: uploadError || "Failed to upload CV." };
  }
  const cleanName = String(file.name || "Saved CV").slice(0, 140);
  const { error } = await supabase
    .from("profiles")
    .update({ default_cv_path: path, default_cv_name: cleanName })
    .eq("id", userId);
  if (error) {
    return { path: null, name: null, error: error.message };
  }
  return { path, name: cleanName, error: null };
}

export async function clearProfileDefaultCv(userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return { error: "Not signed in." };
  const { error } = await supabase
    .from("profiles")
    .update({ default_cv_path: null, default_cv_name: null })
    .eq("id", userId);
  return { error: error?.message || null };
}

/* =========================== JOB POSTING =========================== */
export async function uploadJobImage(userId, file) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !file) {
    return { url: null, error: "Select a valid image." };
  }
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    return { url: null, error: "Please upload a JPG, PNG, or WebP flyer/image." };
  }
  if (file.size > 5 * 1024 * 1024) {
    return { url: null, error: "Image must be 5MB or smaller." };
  }

  const ext =
    (file.name?.split(".").pop() || "jpg")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "") || "jpg";
  const path = `${userId}/job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;

  const buckets = ["job-images", "lost-found-images", "marketplace", "chat-media"];
  let uploadedBucket = null;
  let lastError = null;
  for (const bucket of buckets) {
    const { error } = await supabase.storage
      .from(bucket)
      .upload(path, file, { cacheControl: "3600", upsert: false });
    if (!error) {
      uploadedBucket = bucket;
      break;
    }
    lastError = error;
  }

  if (!uploadedBucket) {
    return { url: null, error: lastError?.message || "Could not upload image." };
  }
  const { data } = supabase.storage.from(uploadedBucket).getPublicUrl(path);
  return { url: data?.publicUrl || null, error: null };
}

function hydrateJobRowForUi(row) {
  if (!row) return row;
  const extras = extractJobExtras(row);
  return {
    ...row,
    job_type: extras.customJobType || row.job_type,
    description: extras.cleanDescription,
    external_apply_url: extras.externalApplyUrl || null,
    external_host: extras.externalHost || "",
    image_url: extras.primaryImageUrl || null,
    image_urls: extras.images,
    is_external: extras.isExternal,
  };
}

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
  externalApplyUrl = "",
  imageUrls = [],
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) {
    return { job: null, error: "Please log in to post a job." };
  }

  const check = validateJobFields({
    title,
    employerName,
    jobType,
    description,
    deadline,
    salaryText,
    externalApplyUrl,
  });
  if (!check.ok) return { job: null, error: check.error };

  const requirements = String(requirementsText || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const cleanImages = (Array.isArray(imageUrls) ? imageUrls : [])
    .filter((u) => typeof u === "string" && /^https?:\/\//i.test(u.trim()))
    .map((u) => u.trim())
    .slice(0, 3);

  const uniqueSlug = `${slugify(check.cleanTitle)}-${Date.now().toString(36).slice(-5)}`;

  const baseRow = {
    slug: uniqueSlug,
    employer_id: userId,
    employer_name: check.cleanEmployer,
    employer_verified: Boolean(employerVerified),
    title: check.cleanTitle,
    job_type: check.cleanJobType,
    campus_location: (campusLocation || "").trim() || "MOUAU, Umudike",
    work_hours: workHours.trim() || null,
    salary_text: formatNairaText(check.cleanSalary, "Negotiable"),
    deadline: deadline.trim() || "Open until filled",
    description: check.cleanDesc,
    requirements,
    application_instructions:
      applicationInstructions.trim() ||
      (check.cleanApplyUrl
        ? "Apply using the external application link."
        : "Apply directly via MOUAU Connect."),
    status: "published",
  };

  let { data, error } = await supabase
    .from("jobs")
    .insert({
      ...baseRow,
      external_apply_url: check.cleanApplyUrl || null,
      image_url: cleanImages[0] || null,
      image_urls: cleanImages,
    })
    .select()
    .single();

  if (error) {
    const errText = `${error.code || ""} ${error.message || ""} ${error.details || ""}`;
    const isSchemaOrTypeFallback =
      error.code === "42703" ||
      error.code === "PGRST204" ||
      error.code === "23514" ||
      /external_apply_url|image_url|image_urls|job_type|check constraint/i.test(errText);

    if (isSchemaOrTypeFallback) {
      const legacyType = mapToLegacyJobType(check.cleanJobType);
      const needsCustomTypeTrailer = legacyType !== check.cleanJobType;
      const retry = await supabase
        .from("jobs")
        .insert({
          ...baseRow,
          job_type: legacyType,
          description: buildJobStoredDescription(check.cleanDesc, {
            applyUrl: check.cleanApplyUrl,
            images: cleanImages,
            customJobType: needsCustomTypeTrailer ? check.cleanJobType : "",
          }),
        })
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }
  }

  if (error) return { job: null, error: error.message };

  await revalidateJobsCache(data.slug);
  await logAccountActivity(
    userId,
    "job_posted",
    `Posted job "${check.cleanTitle}" (${check.cleanJobType})`
  );
  return { job: hydrateJobRowForUi(data), error: null };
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
  externalApplyUrl = "",
  imageUrls = [],
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !jobId || !userId) {
    return { job: null, error: "Invalid job update request." };
  }

  const check = validateJobFields({
    title,
    employerName,
    jobType,
    description,
    deadline,
    salaryText,
    externalApplyUrl,
  });
  if (!check.ok) return { job: null, error: check.error };

  const requirements = String(requirementsText || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const cleanImages = (Array.isArray(imageUrls) ? imageUrls : [])
    .filter((u) => typeof u === "string" && /^https?:\/\//i.test(u.trim()))
    .map((u) => u.trim())
    .slice(0, 3);

  const baseUpdate = {
    employer_name: check.cleanEmployer,
    title: check.cleanTitle,
    job_type: check.cleanJobType,
    campus_location: (campusLocation || "").trim() || "MOUAU, Umudike",
    work_hours: workHours.trim() || null,
    salary_text: formatNairaText(check.cleanSalary, "Negotiable"),
    deadline: deadline.trim() || "Open until filled",
    description: check.cleanDesc,
    requirements,
    application_instructions:
      applicationInstructions.trim() ||
      (check.cleanApplyUrl
        ? "Apply using the external application link."
        : "Apply directly via MOUAU Connect."),
  };

  let { data, error } = await supabase
    .from("jobs")
    .update({
      ...baseUpdate,
      external_apply_url: check.cleanApplyUrl || null,
      image_url: cleanImages[0] || null,
      image_urls: cleanImages,
    })
    .eq("id", jobId)
    .eq("employer_id", userId)
    .select()
    .single();

  if (error) {
    const errText = `${error.code || ""} ${error.message || ""} ${error.details || ""}`;
    const isSchemaOrTypeFallback =
      error.code === "42703" ||
      error.code === "PGRST204" ||
      error.code === "23514" ||
      /external_apply_url|image_url|image_urls|job_type|check constraint/i.test(errText);

    if (isSchemaOrTypeFallback) {
      const legacyType = mapToLegacyJobType(check.cleanJobType);
      const needsCustomTypeTrailer = legacyType !== check.cleanJobType;
      const retry = await supabase
        .from("jobs")
        .update({
          ...baseUpdate,
          job_type: legacyType,
          description: buildJobStoredDescription(check.cleanDesc, {
            applyUrl: check.cleanApplyUrl,
            images: cleanImages,
            customJobType: needsCustomTypeTrailer ? check.cleanJobType : "",
          }),
        })
        .eq("id", jobId)
        .eq("employer_id", userId)
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }
  }

  if (error) return { job: null, error: error.message };

  await revalidateJobsCache(data.slug);
  await logAccountActivity(
    userId,
    "job_updated",
    `Updated job listing "${check.cleanTitle}"`
  );
  return { job: hydrateJobRowForUi(data), error: null };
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
  return error || !Array.isArray(data) ? [] : data.map(hydrateJobRowForUi);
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

export async function fetchApplicationHistory(applicationIds = []) {
  const supabase = getSupabaseBrowserClient();
  const ids = Array.isArray(applicationIds)
    ? applicationIds.filter(Boolean)
    : [applicationIds].filter(Boolean);
  if (!supabase || ids.length === 0) return {};

  const { data, error } = await supabase
    .from("job_application_events")
    .select("*")
    .in("application_id", ids)
    .order("created_at", { ascending: true });

  if (error || !Array.isArray(data)) return {};
  const byApp = {};
  for (const ev of data) {
    if (!byApp[ev.application_id]) byApp[ev.application_id] = [];
    byApp[ev.application_id].push(ev);
  }
  return byApp;
}

export async function updateJobApplicationStatus({
  applicationId,
  status,
  employerNote = "",
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !applicationId) {
    return {
      application: null,
      email: { sent: false, error: null },
      error: "Invalid application update request.",
    };
  }
  const cleanStatus = normalizeApplicationStatus(status);
  if (
    !["submitted", "under_review", "shortlisted", "selected", "not_selected"].includes(
      cleanStatus
    )
  ) {
    return {
      application: null,
      email: { sent: false, error: null },
      error: "Unsupported application status.",
    };
  }

  const trimmedNote = String(employerNote || "").trim().slice(0, 1000);

  const { data: rpcResult, error: rpcError } = await supabase.rpc(
    "update_job_application_status",
    {
      p_application_id: applicationId,
      p_status: cleanStatus,
      p_message: trimmedNote || null,
    }
  );

  if (rpcError) {
    if (/function.*does not exist|42883/i.test(rpcError.message || "")) {
      return {
        application: null,
        email: { sent: false, error: null },
        error:
          "Database migration 038_job_application_lifecycle.sql must be run in Supabase SQL Editor.",
      };
    }
    return {
      application: null,
      email: { sent: false, error: null },
      error: rpcError.message,
    };
  }

  if (!rpcResult?.event_id) {
    return {
      application: null,
      unchanged: true,
      email: { sent: false, error: null },
      error: null,
    };
  }

  const { data: updatedApp } = await supabase
    .from("job_applications")
    .select("*")
    .eq("id", applicationId)
    .maybeSingle();

  const email = await sendJobApplicationEmail(rpcResult.event_id);

  return {
    application: updatedApp || null,
    eventId: rpcResult.event_id,
    statusChanged: Boolean(rpcResult.changed),
    email,
    error: null,
  };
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
  savedCvPath = null,
  coverNote,
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) {
    return { application: null, error: "Please log in to submit your application." };
  }

  const cleanEmail = (applicantEmail || "").trim();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return {
      application: null,
      error: "Please enter a valid Gmail or email address to receive status updates.",
    };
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

  let cvPath = savedCvPath || null;
  if (cvFile) {
    const { path, error: uploadErr } = await uploadJobResume(userId, cvFile);
    if (uploadErr) {
      return { application: null, error: uploadErr };
    }
    cvPath = path;
  }

  const baseRow = {
    user_id: userId,
    job_slug: jobSlug,
    job_title: jobTitle,
    employer_name: employerName || "",
    campus_location: campusLocation || "MOUAU, Umudike",
    applicant_name: applicantName || "MOUAU Member",
    applicant_email: cleanEmail,
    applicant_phone: cleanPhone || null,
    portfolio_url: cleanPortfolio || null,
    cover_note: cleanNote,
    status: "submitted",
  };

  let { data, error } = await supabase
    .from("job_applications")
    .insert(cvPath ? { ...baseRow, cv_path: cvPath } : baseRow)
    .select()
    .single();

  if (error && cvPath && /cv_path|PGRST204|42703/i.test(error.message || "")) {
    const retry = await supabase
      .from("job_applications")
      .insert(baseRow)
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

  // Trigger confirmation email for the newly recorded "submitted" event
  let email = { sent: false, error: null };
  try {
    const { data: ev } = await supabase
      .from("job_application_events")
      .select("id")
      .eq("application_id", data.id)
      .eq("to_status", "submitted")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (ev?.id) {
      email = await sendJobApplicationEmail(ev.id);
    }
  } catch {
    // Non-blocking
  }

  await logAccountActivity(
    userId,
    "job_applied",
    `Applied for ${jobTitle} at ${employerName || "Employer"}`
  );
  return { application: data, email, error: null };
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
  const { error } = await supabase.rpc("withdraw_job_application", {
    p_application_id: applicationId,
  });
  if (error) {
    if (/function.*does not exist|42883/i.test(error.message || "")) {
      return {
        error:
          "Database migration 038_job_application_lifecycle.sql must be run in Supabase SQL Editor.",
      };
    }
    return { error: error.message };
  }
  return { error: null };
}

/* =========================== EVENT RSVPS =========================== */
export async function getEventRsvpState(userId, eventSlug) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !eventSlug) {
    return { status: null, extraGoing: 0, extraInterested: 0 };
  }

  const { data: counts } = await supabase.rpc("get_event_rsvp_counts", {
    p_event_slug: eventSlug,
  });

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
    extraGoing: counts?.[0]?.going_count || 0,
    extraInterested: counts?.[0]?.interested_count || 0,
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

  const { data: eligible, error: eventError } = await supabase
    .from("events")
    .select("status, starts_at")
    .eq("slug", eventSlug)
    .maybeSingle();
  if (eventError || !eligible || eligible.status !== "published" || !eligible.starts_at || new Date(eligible.starts_at).getTime() <= Date.now()) {
    return { status: null, error: "This event is no longer accepting RSVPs." };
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
