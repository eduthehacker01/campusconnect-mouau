"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  countApplicationStatuses,
  deletePostedJob,
  fetchApplicationHistory,
  fetchEmployerJobApplicants,
  fetchOwnPostedJobs,
  getApplicationStatusMeta,
  normalizeApplicationStatus,
  publishJobListing,
  togglePostedJobStatus,
  updateJobApplicationStatus,
  updatePostedJob,
} from "@/lib/data/workflowsClient";
import { fetchSavedItemSaversByType } from "@/lib/data/marketplaceClient";
import { isDeadlineExpired } from "@/lib/utils/contentStatus";
import { getRoleApplicationStatus } from "@/lib/constants/accountCategories";
import { extractJobExtras, formatNairaText, INPUT_CLASS } from "@/lib/utils/format";
import { Badge } from "@/components/ui/Badge";
import { JobFormWithPreview } from "@/components/jobs/JobFormWithPreview";
import { ApplicationTimeline } from "@/components/jobs/ApplicationTimeline";
import { SecureCvButton } from "@/components/jobs/SecureCvButton";
import {
  ArrowLeftIcon,
  BookmarkIcon,
  BriefcaseIcon,
  ChevronDownIcon,
  CloseIcon,
  PlusIcon,
  UsersIcon,
} from "@/components/ui/Icons";

const EMPLOYER_STATUS_OPTIONS = [
  { value: "submitted", label: "Submitted" },
  { value: "under_review", label: "Under Review" },
  { value: "shortlisted", label: "Shortlisted" },
  { value: "selected", label: "Selected / Hired" },
  { value: "not_selected", label: "Not Selected" },
];

function formatInterviewMessage({ date, time, venue = "" }) {
  if (!date || !time) return "";
  const dt = new Date(`${date}T${time}`);
  const formattedDate = Number.isNaN(dt.getTime())
    ? date
    : dt.toLocaleDateString("en-NG", {
        weekday: "long",
        day: "numeric",
        month: "short",
        year: "numeric",
      });
  const formattedTime = Number.isNaN(dt.getTime())
    ? time
    : dt.toLocaleTimeString("en-NG", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      });
  const cleanVenue = venue.trim();
  const base = `Congratulations! You have been selected for an interview on ${formattedDate} at ${formattedTime}.`;
  return cleanVenue ? `${base} Venue: ${cleanVenue}.` : base;
}

function MyJobPostsContent() {
  const searchParams = useSearchParams();
  const { user, profile, showToast } = useAuthGate();

  const [postedJobs, setPostedJobs] = useState([]);
  const [savedBySlug, setSavedBySlug] = useState({});
  const [applicants, setApplicants] = useState([]);
  const [historyByApp, setHistoryByApp] = useState({});
  const [applicantProfiles, setApplicantProfiles] = useState({});
  const [loading, setLoading] = useState(true);

  const [formMode, setFormMode] = useState(
    searchParams.get("post") === "1" ? "create" : null
  ); // null | "create" | "edit"
  const [editingJob, setEditingJob] = useState(null);
  const [savingForm, setSavingForm] = useState(false);
  const [formError, setFormError] = useState("");

  const [expandedJobSlug, setExpandedJobSlug] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [statusBusyId, setStatusBusyId] = useState(null);
  const [draftEdits, setDraftEdits] = useState({});
  const [interviewOpenAppId, setInterviewOpenAppId] = useState(null);
  const [interviewDrafts, setInterviewDrafts] = useState({});
  const [savingAppId, setSavingAppId] = useState(null);

  useEffect(() => {
    if (searchParams.get("post") === "1") {
      setEditingJob(null);
      setFormMode("create");
    }
  }, [searchParams]);

  const loadEmployerWorkspace = useCallback(async () => {
    if (!user?.id) return;
    const [jobs, savers] = await Promise.all([
      fetchOwnPostedJobs(user.id),
      fetchSavedItemSaversByType("job"),
    ]);
    setPostedJobs(jobs);
    setSavedBySlug(savers || {});
    if (jobs.length > 0) {
      const apps = await fetchEmployerJobApplicants(
        user.id,
        jobs.map((j) => j.slug)
      );
      setApplicants(apps);
      if (apps.length > 0) {
        const history = await fetchApplicationHistory(apps.map((a) => a.id));
        setHistoryByApp(history);

        const userIds = Array.from(new Set(apps.map((a) => a.user_id).filter(Boolean)));
        const supabase = getSupabaseBrowserClient();
        if (supabase && userIds.length > 0) {
          const { data: profs } = await supabase
            .from("profiles")
            .select("id, username, full_name, department")
            .in("id", userIds);
          if (Array.isArray(profs)) {
            const map = {};
            for (const p of profs) map[p.id] = p;
            setApplicantProfiles(map);
          }
        }
      } else {
        setHistoryByApp({});
        setApplicantProfiles({});
      }
    } else {
      setApplicants([]);
      setHistoryByApp({});
      setApplicantProfiles({});
    }
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    loadEmployerWorkspace();
  }, [loadEmployerWorkspace]);

  // Realtime sync for new applications, withdrawals, and status history
  useEffect(() => {
    if (!user?.id) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const channel = supabase
      .channel(`employer-jobs-${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "job_applications" },
        () => {
          loadEmployerWorkspace();
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "job_application_events" },
        () => {
          loadEmployerWorkspace();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, loadEmployerWorkspace]);

  const applicantStats = useMemo(
    () => countApplicationStatuses(applicants),
    [applicants]
  );

  const applicantsByJobSlug = useMemo(() => {
    const map = new Map();
    for (const app of applicants) {
      const arr = map.get(app.job_slug) || [];
      arr.push(app);
      map.set(app.job_slug, arr);
    }
    return map;
  }, [applicants]);

  const handleOpenCreate = () => {
    if (formMode === "create") {
      setFormMode(null);
      return;
    }
    setEditingJob(null);
    setFormError("");
    setFormMode("create");
  };

  const handleOpenEdit = (job) => {
    setEditingJob(job);
    setFormError("");
    setFormMode("edit");
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleFormSubmit = async (values) => {
    if (!user?.id) return;
    setFormError("");
    setSavingForm(true);

    if (formMode === "edit" && editingJob) {
      const { job, error } = await updatePostedJob({
        jobId: editingJob.id,
        userId: user.id,
        ...values,
      });
      setSavingForm(false);
      if (error) {
        setFormError(error);
        return;
      }
      setPostedJobs((prev) => prev.map((j) => (j.id === job.id ? job : j)));
      setEditingJob(null);
      setFormMode(null);
      showToast("Job listing updated.");
      return;
    }

    const { job, error } = await publishJobListing({
      userId: user.id,
      employerVerified:
        profile?.kyc_status === "approved" ||
        getRoleApplicationStatus(profile, "employer_recruiter") === "approved",
      ...values,
    });
    setSavingForm(false);
    if (error) {
      setFormError(error);
      return;
    }
    setPostedJobs((prev) => [job, ...prev]);
    setFormMode(null);
    showToast("Job posted live on MOUAU Connect!");
  };

  const handleToggleJobStatus = async (job) => {
    if (!user?.id) return;
    const nextStatus = job.status === "closed" ? "published" : "closed";
    setStatusBusyId(job.id);
    const { job: updated, error } = await togglePostedJobStatus(
      job.id,
      user.id,
      nextStatus
    );
    setStatusBusyId(null);

    if (error) {
      showToast(error);
      return;
    }
    setPostedJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
    showToast(
      nextStatus === "closed"
        ? "Job closed — no new applications accepted."
        : "Job reopened publicly."
    );
  };

  const handleDeleteJob = async (job) => {
    if (!user?.id) return;
    const { error } = await deletePostedJob(job.id, user.id, job.slug);
    setConfirmDeleteId(null);
    if (error) {
      showToast(error);
      return;
    }
    setPostedJobs((prev) => prev.filter((j) => j.id !== job.id));
    setApplicants((prev) => prev.filter((a) => a.job_slug !== job.slug));
    if (editingJob?.id === job.id) {
      setEditingJob(null);
      setFormMode(null);
    }
    showToast("Job listing deleted.");
  };

  const handleSendInterviewInvite = async (app, job) => {
    const iv = interviewDrafts[app.id] || {};
    if (!iv.date || !iv.time) {
      showToast("Please select both the interview date and time.", "error");
      return;
    }

    const message = formatInterviewMessage({
      date: iv.date,
      time: iv.time,
      venue: iv.venue ?? job.campus_location ?? "",
    });
    const currentStatus = normalizeApplicationStatus(app.status);
    const nextStatus = currentStatus === "selected" ? "selected" : "shortlisted";

    setSavingAppId(app.id);
    const { application, email, error } = await updateJobApplicationStatus({
      applicationId: app.id,
      status: nextStatus,
      employerNote: message,
    });
    setSavingAppId(null);

    if (error) {
      showToast(error, "error");
      return;
    }

    if (application) {
      setApplicants((prev) =>
        prev.map((row) => (row.id === application.id ? application : row))
      );
    }

    setInterviewOpenAppId(null);
    setInterviewDrafts((prev) => {
      const next = { ...prev };
      delete next[app.id];
      return next;
    });
    await loadEmployerWorkspace();

    if (email?.sent) {
      showToast("Interview invite sent via in-app notification & email!");
    } else if (email?.error) {
      showToast(
        `Interview invite saved & in-app notification sent (email not sent: ${email.error})`,
        "info"
      );
    } else {
      showToast("Interview invite sent to applicant.");
    }
  };

  const handleUpdateApplicant = async (app) => {
    const draft = draftEdits[app.id] || {};
    const currentStatus = normalizeApplicationStatus(app.status);
    const nextStatus = draft.status ?? currentStatus;
    const nextNote = draft.employer_note ?? "";

    setSavingAppId(app.id);
    const { application, unchanged, email, error } =
      await updateJobApplicationStatus({
        applicationId: app.id,
        status: nextStatus,
        employerNote: nextNote,
      });
    setSavingAppId(null);

    if (error) {
      showToast(error, "error");
      return;
    }

    if (unchanged) {
      showToast("No status or message changes to save.", "info");
      return;
    }

    if (application) {
      setApplicants((prev) =>
        prev.map((row) => (row.id === application.id ? application : row))
      );
    }

    // Clear the message draft so subsequent updates don't resend the same note
    setDraftEdits((prev) => {
      const next = { ...prev };
      delete next[app.id];
      return next;
    });

    await loadEmployerWorkspace();

    if (email?.sent) {
      showToast("Application updated, in-app notification & email sent.");
    } else if (email?.error) {
      showToast(
        `Application updated & in-app notification created (email not sent: ${email.error})`,
        "info"
      );
    } else {
      showToast("Application updated and applicant notified.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard"
            aria-label="Back to Dashboard"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/[0.1] bg-white/[0.04] text-brand-400 transition hover:bg-white/[0.08] hover:text-brand-300"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              Employer Hub
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              My Job Posts
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/dashboard/applications" className="btn-secondary">
            My Applications
          </Link>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="btn-primary"
          >
            {formMode === "create" ? (
              <CloseIcon className="h-3.5 w-3.5" />
            ) : (
              <PlusIcon className="h-3.5 w-3.5" />
            )}
            <span>{formMode === "create" ? "Close Form" : "Post a Job"}</span>
          </button>
        </div>
      </div>

      {!loading && applicants.length > 0 && (
        <div
          className={`grid grid-cols-2 gap-2.5 ${
            applicantStats.withdrawn > 0 ? "sm:grid-cols-3 lg:grid-cols-6" : "sm:grid-cols-5"
          }`}
        >
          <div className="surface-panel px-3.5 py-2.5">
            <p className="text-[11px] text-slate-400">Total Applicants</p>
            <p className="mt-0.5 text-lg font-bold text-white">
              {applicantStats.total}
            </p>
          </div>
          <div className="surface-panel px-3.5 py-2.5">
            <p className="text-[11px] text-slate-400">Submitted</p>
            <p className="mt-0.5 text-lg font-bold text-slate-200">
              {applicantStats.submitted}
            </p>
          </div>
          <div className="surface-panel px-3.5 py-2.5">
            <p className="text-[11px] text-slate-400">In Progress</p>
            <p className="mt-0.5 text-lg font-bold text-brand-400">
              {applicantStats.in_progress}
            </p>
          </div>
          <div className="surface-panel px-3.5 py-2.5">
            <p className="text-[11px] text-slate-400">Selected</p>
            <p className="mt-0.5 text-lg font-bold text-gold-400">
              {applicantStats.selected}
            </p>
          </div>
          <div className="surface-panel px-3.5 py-2.5">
            <p className="text-[11px] text-slate-400">Not Selected</p>
            <p className="mt-0.5 text-lg font-bold text-slate-400">
              {applicantStats.not_selected}
            </p>
          </div>
          {applicantStats.withdrawn > 0 && (
            <div className="surface-panel px-3.5 py-2.5">
              <p className="text-[11px] text-slate-400">Withdrawn</p>
              <p className="mt-0.5 text-lg font-bold text-slate-400">
                {applicantStats.withdrawn}
              </p>
            </div>
          )}
        </div>
      )}

      {formMode && (
        <JobFormWithPreview
          key={editingJob?.id || "new-job"}
          mode={formMode}
          userId={user?.id}
          employerVerified={
            profile?.kyc_status === "approved" ||
            getRoleApplicationStatus(profile, "employer_recruiter") === "approved"
          }
          initialValues={
            formMode === "edit" && editingJob
              ? (() => {
                  const extras = extractJobExtras(editingJob);
                  return {
                    title: editingJob.title,
                    employerName: editingJob.employer_name,
                    jobType: editingJob.job_type,
                    campusLocation: editingJob.campus_location,
                    workHours: editingJob.work_hours || "",
                    salaryText: editingJob.salary_text || "",
                    deadline: editingJob.deadline || "",
                    description: extras.cleanDescription || "",
                    requirementsText: Array.isArray(editingJob.requirements)
                      ? editingJob.requirements.join("\n")
                      : "",
                    applicationInstructions:
                      editingJob.application_instructions || "",
                    externalApplyUrl: extras.externalApplyUrl || "",
                    imageUrls: extras.images || [],
                  };
                })()
              : {
                  employerName:
                    profile?.full_name ||
                    user?.user_metadata?.full_name ||
                    "",
                }
          }
          submitting={savingForm}
          serverError={formError}
          onSubmit={handleFormSubmit}
          onCancel={() => {
            setFormMode(null);
            setEditingJob(null);
            setFormError("");
          }}
        />
      )}

      {loading ? (
        <div className="surface-panel p-6 text-xs text-slate-400">
          Loading your job posts &amp; applicants…
        </div>
      ) : postedJobs.length === 0 ? (
        <div className="surface-panel p-8 text-center">
          <BriefcaseIcon className="mx-auto h-6 w-6 text-slate-500" />
          <p className="mt-2 text-sm font-semibold text-white">
            No job posts yet
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Post a part-time role, internship, or freelance gig to connect with
            MOUAU students and local talent.
          </p>
          {!formMode && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="btn-primary mt-4 inline-flex"
            >
              <PlusIcon className="h-3.5 w-3.5" />
              <span>Post Your First Job</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {postedJobs.map((job) => {
            const jobApps = applicantsByJobSlug.get(job.slug) || [];
            const isClosed = job.status === "closed";
            const deadlineExpired = isDeadlineExpired(job.deadline);
            const isExpanded = expandedJobSlug === job.slug;
            const jobExtras = extractJobExtras(job);

            return (
              <article key={job.id} className="surface-panel p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="brand">{job.job_type}</Badge>
                      {jobExtras.isExternal && (
                        <Badge variant="subtle">External Link</Badge>
                      )}
                      {isClosed ? (
                        <Badge variant="danger">Closed</Badge>
                      ) : deadlineExpired ? (
                        <Badge variant="danger">Deadline Passed</Badge>
                      ) : (
                        <Badge variant="verified">Active</Badge>
                      )}
                      <span className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-0.5 text-[11px] font-medium text-slate-200">
                        <UsersIcon className="h-3 w-3 text-brand-400" />
                        <span>
                          {jobApps.length}{" "}
                          {jobApps.length === 1 ? "applicant" : "applicants"}
                        </span>
                      </span>
                    </div>

                    <Link
                      href={`/jobs/${job.slug}`}
                      className="mt-2.5 block text-base font-semibold text-white transition hover:text-brand-300"
                    >
                      {job.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {job.employer_name} · {job.campus_location} ·{" "}
                      <span className="text-slate-300">{formatNairaText(job.salary_text, "Negotiable")}</span>
                    </p>
                    {Array.isArray(savedBySlug[job.slug]) &&
                      savedBySlug[job.slug].length > 0 && (() => {
                        const savers = savedBySlug[job.slug];
                        return (
                          <div className="mt-2 inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-brand-500/20 bg-brand-600/10 px-2.5 py-1 text-[11px] text-brand-200">
                            <BookmarkIcon className="h-3.5 w-3.5 shrink-0 text-brand-400" />
                            <span>Saved by</span>
                            {savers.slice(0, 3).map((s, idx) => (
                              <span key={`${s.user_id}-${idx}`} className="inline-flex items-center">
                                {s.username ? (
                                  <Link
                                    href={`/people/${s.username}`}
                                    className="font-semibold text-white underline-offset-2 hover:underline"
                                  >
                                    {s.name}
                                  </Link>
                                ) : (
                                  <span className="font-semibold text-white">{s.name}</span>
                                )}
                                {idx < Math.min(savers.length, 3) - 1 && <span>,</span>}
                              </span>
                            ))}
                            {savers.length > 3 && (
                              <span className="text-slate-300">
                                +{savers.length - 3} more
                              </span>
                            )}
                          </div>
                        );
                      })()}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedJobSlug(isExpanded ? null : job.slug)
                      }
                      className="btn-primary px-3 py-1.5"
                    >
                      <UsersIcon className="h-3.5 w-3.5" />
                      <span>Applicants ({jobApps.length})</span>
                      <ChevronDownIcon
                        className={`h-3.5 w-3.5 transition-transform ${
                          isExpanded ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(job)}
                      className="btn-secondary px-3 py-1.5"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleJobStatus(job)}
                      disabled={statusBusyId === job.id}
                      className="btn-secondary px-3 py-1.5"
                    >
                      {statusBusyId === job.id
                        ? "Updating…"
                        : isClosed
                        ? "Reopen Job"
                        : "Close Job"}
                    </button>
                    <Link
                      href={`/jobs/${job.slug}`}
                      className="btn-secondary px-3 py-1.5"
                    >
                      View Live
                    </Link>

                    {confirmDeleteId === job.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDeleteJob(job)}
                          className="btn-danger px-2.5 py-1.5"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="btn-ghost px-2 py-1.5 text-xs"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(job.id)}
                        className="btn-danger px-3 py-1.5"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>

                {/* Expanded Applicants Management Panel */}
                {isExpanded && (
                  <div className="space-y-3 border-t border-white/[0.08] pt-4">
                    <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-400">
                      Applicants for {job.title}
                    </h2>

                    {jobApps.length === 0 ? (
                      <div className="rounded-xl border border-white/[0.06] bg-forest-950/60 p-5 text-center text-xs text-slate-400">
                        No applications received for this role yet.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {jobApps.map((app) => {
                          const normalizedStatus = normalizeApplicationStatus(app.status);
                          const meta = getApplicationStatusMeta(normalizedStatus);
                          const draft = draftEdits[app.id] || {};
                          const selectedStatus = draft.status ?? normalizedStatus;
                          const noteValue = draft.employer_note ?? "";
                          const isBusy = savingAppId === app.id;
                          const isWithdrawn = normalizedStatus === "withdrawn";
                          const applicantProfile = applicantProfiles[app.user_id];
                          const appEvents = historyByApp[app.id] || [];

                          return (
                            <div
                              key={app.id}
                              className="space-y-3 rounded-xl border border-white/[0.08] bg-forest-950/70 p-4"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <p className="text-sm font-semibold text-white">
                                      {app.applicant_name}
                                    </p>
                                    <Badge variant={meta.variant}>
                                      {meta.label}
                                    </Badge>
                                  </div>
                                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                                    {app.applicant_email && (
                                      <a
                                        href={`mailto:${app.applicant_email}`}
                                        className="text-brand-300 hover:underline"
                                      >
                                        {app.applicant_email}
                                      </a>
                                    )}
                                    {app.applicant_phone && (
                                      <a
                                        href={`tel:${app.applicant_phone.replace(/\s+/g, "")}`}
                                        className="text-slate-200 hover:text-brand-300"
                                      >
                                        {app.applicant_phone}
                                      </a>
                                    )}
                                    <span>
                                      Applied{" "}
                                      {new Date(app.created_at).toLocaleDateString(
                                        "en-NG",
                                        { dateStyle: "medium" }
                                      )}
                                    </span>
                                  </div>
                                </div>

                                <div className="flex flex-wrap gap-2">
                                  {applicantProfile?.username && (
                                    <Link
                                      href={`/people/${applicantProfile.username}`}
                                      className="btn-secondary px-3 py-1.5 text-[11px]"
                                    >
                                      View Profile
                                    </Link>
                                  )}
                                  {app.portfolio_url && (
                                    <a
                                      href={app.portfolio_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="btn-secondary px-3 py-1.5 text-[11px]"
                                    >
                                      Portfolio ↗
                                    </a>
                                  )}
                                  <SecureCvButton
                                    application={app}
                                    onError={(msg) => showToast(msg, "error")}
                                  />
                                </div>
                              </div>

                              <p className="whitespace-pre-line rounded-lg border border-white/[0.06] bg-black/25 p-3 text-xs leading-relaxed text-slate-300">
                                {app.cover_note}
                              </p>

                              {/* Status & Communication History */}
                              <div className="rounded-lg border border-white/[0.06] bg-black/20 p-3">
                                <ApplicationTimeline
                                  compact
                                  events={appEvents}
                                  currentStatus={normalizedStatus}
                                  createdAt={app.created_at}
                                  employerName={job.employer_name || "Employer"}
                                />
                              </div>

                              {/* Employer Review Controls */}
                              {isWithdrawn ? (
                                <p className="border-t border-white/[0.06] pt-3 text-xs text-slate-400">
                                  This applicant withdrew their application. Status changes are disabled.
                                </p>
                              ) : (
                                <div className="space-y-3 border-t border-white/[0.06] pt-3">
                                  {/* Physical Interview Scheduler */}
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-[11px] font-medium text-slate-300">
                                      Update Status or Send Interview Invite
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (interviewOpenAppId === app.id) {
                                          setInterviewOpenAppId(null);
                                        } else {
                                          setInterviewOpenAppId(app.id);
                                          setInterviewDrafts((prev) => ({
                                            ...prev,
                                            [app.id]: {
                                              date: prev[app.id]?.date || "",
                                              time: prev[app.id]?.time || "10:00",
                                              venue:
                                                prev[app.id]?.venue ??
                                                (job.campus_location || ""),
                                            },
                                          }));
                                        }
                                      }}
                                      className="btn-secondary border-brand-500/35 px-3 py-1 text-[11px] text-brand-300"
                                    >
                                      {interviewOpenAppId === app.id
                                        ? "Close Interview Invite"
                                        : "Schedule Physical Interview"}
                                    </button>
                                  </div>

                                  {interviewOpenAppId === app.id && (() => {
                                    const iv = interviewDrafts[app.id] || {};
                                    const previewText = formatInterviewMessage({
                                      date: iv.date,
                                      time: iv.time,
                                      venue: iv.venue || "",
                                    });
                                    return (
                                      <div className="space-y-3 rounded-xl border border-brand-500/25 bg-brand-500/5 p-3.5">
                                        <p className="text-xs font-semibold text-white">
                                          Send Physical Interview Invitation
                                        </p>
                                        <div className="grid gap-2.5 sm:grid-cols-3">
                                          <div>
                                            <label
                                              htmlFor={`iv-date-${app.id}`}
                                              className="mb-1 block text-[11px] text-slate-400"
                                            >
                                              Interview Date *
                                            </label>
                                            <input
                                              id={`iv-date-${app.id}`}
                                              type="date"
                                              value={iv.date || ""}
                                              onChange={(e) =>
                                                setInterviewDrafts((prev) => ({
                                                  ...prev,
                                                  [app.id]: {
                                                    ...prev[app.id],
                                                    date: e.target.value,
                                                  },
                                                }))
                                              }
                                              className={`${INPUT_CLASS} py-2 text-xs`}
                                            />
                                          </div>
                                          <div>
                                            <label
                                              htmlFor={`iv-time-${app.id}`}
                                              className="mb-1 block text-[11px] text-slate-400"
                                            >
                                              Interview Time *
                                            </label>
                                            <input
                                              id={`iv-time-${app.id}`}
                                              type="time"
                                              value={iv.time || ""}
                                              onChange={(e) =>
                                                setInterviewDrafts((prev) => ({
                                                  ...prev,
                                                  [app.id]: {
                                                    ...prev[app.id],
                                                    time: e.target.value,
                                                  },
                                                }))
                                              }
                                              className={`${INPUT_CLASS} py-2 text-xs`}
                                            />
                                          </div>
                                          <div>
                                            <label
                                              htmlFor={`iv-venue-${app.id}`}
                                              className="mb-1 block text-[11px] text-slate-400"
                                            >
                                              Venue / Address (Optional)
                                            </label>
                                            <input
                                              id={`iv-venue-${app.id}`}
                                              type="text"
                                              value={iv.venue || ""}
                                              onChange={(e) =>
                                                setInterviewDrafts((prev) => ({
                                                  ...prev,
                                                  [app.id]: {
                                                    ...prev[app.id],
                                                    venue: e.target.value,
                                                  },
                                                }))
                                              }
                                              placeholder="e.g. MOUAU Main Gate / Office"
                                              className={`${INPUT_CLASS} py-2 text-xs`}
                                            />
                                          </div>
                                        </div>

                                        {previewText && (
                                          <div className="rounded-lg border border-white/[0.08] bg-forest-950/80 p-2.5 text-xs text-slate-200">
                                            <p className="text-[10px] font-semibold uppercase tracking-wider text-brand-400">
                                              Message Preview
                                            </p>
                                            <p className="mt-1 leading-relaxed">
                                              {previewText}
                                            </p>
                                          </div>
                                        )}

                                        <div className="flex flex-wrap items-center gap-2">
                                          <button
                                            type="button"
                                            disabled={isBusy || !iv.date || !iv.time}
                                            onClick={() => handleSendInterviewInvite(app, job)}
                                            className="btn-primary px-4 py-2 text-xs"
                                          >
                                            {isBusy ? "Sending…" : "Send Interview Invite"}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={!previewText}
                                            onClick={() => {
                                              setDraftEdits((prev) => ({
                                                ...prev,
                                                [app.id]: {
                                                  status:
                                                    normalizedStatus === "selected"
                                                      ? "selected"
                                                      : "shortlisted",
                                                  employer_note: previewText,
                                                },
                                              }));
                                              setInterviewOpenAppId(null);
                                            }}
                                            className="btn-secondary px-3 py-2 text-xs"
                                          >
                                            Edit Text First
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })()}

                                  <div className="grid gap-2.5 sm:grid-cols-12">
                                    <div className="sm:col-span-4">
                                      <label
                                        htmlFor={`status-${app.id}`}
                                        className="mb-1 block text-[11px] text-slate-400"
                                      >
                                        Application Status
                                      </label>
                                      <select
                                        id={`status-${app.id}`}
                                        value={selectedStatus}
                                        onChange={(e) =>
                                          setDraftEdits((prev) => ({
                                            ...prev,
                                            [app.id]: {
                                              ...prev[app.id],
                                              status: e.target.value,
                                            },
                                          }))
                                        }
                                        className={`${INPUT_CLASS} py-2 text-xs`}
                                      >
                                        {EMPLOYER_STATUS_OPTIONS.map((opt) => (
                                          <option key={opt.value} value={opt.value}>
                                            {opt.label}
                                          </option>
                                        ))}
                                      </select>
                                    </div>

                                    <div className="sm:col-span-6">
                                      <label
                                        htmlFor={`note-${app.id}`}
                                        className="mb-1 block text-[11px] text-slate-400"
                                      >
                                        Message / Note for Applicant (Optional)
                                      </label>
                                      <input
                                        id={`note-${app.id}`}
                                        value={noteValue}
                                        onChange={(e) =>
                                          setDraftEdits((prev) => ({
                                            ...prev,
                                            [app.id]: {
                                              ...prev[app.id],
                                              employer_note: e.target.value,
                                            },
                                          }))
                                        }
                                        placeholder="Add interview details or feedback to send to the applicant"
                                        className={`${INPUT_CLASS} py-2 text-xs`}
                                      />
                                    </div>

                                    <div className="flex items-end sm:col-span-2">
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleUpdateApplicant(app)}
                                        className="btn-primary w-full py-2"
                                      >
                                        {isBusy ? "Saving…" : "Update"}
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function DashboardMyJobPostsPage() {
  return (
    <Suspense
      fallback={
        <div className="surface-panel p-6 text-xs text-slate-400">
          Loading your job posts…
        </div>
      }
    >
      <MyJobPostsContent />
    </Suspense>
  );
}
