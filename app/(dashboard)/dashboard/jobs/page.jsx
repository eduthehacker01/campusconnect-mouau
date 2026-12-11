"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  deletePostedJob,
  fetchEmployerJobApplicants,
  fetchOwnPostedJobs,
  getApplicationStatusMeta,
  publishJobListing,
  togglePostedJobStatus,
  updateJobApplicationStatus,
  updatePostedJob,
} from "@/lib/data/workflowsClient";
import { isDeadlineExpired } from "@/lib/utils/contentStatus";
import { INPUT_CLASS } from "@/lib/utils/format";
import { Badge } from "@/components/ui/Badge";
import { JobFormWithPreview } from "@/components/jobs/JobFormWithPreview";
import {
  ArrowLeftIcon,
  BriefcaseIcon,
  ChevronDownIcon,
  PlusIcon,
  UsersIcon,
} from "@/components/ui/Icons";

const EMPLOYER_STATUS_OPTIONS = [
  { value: "submitted", label: "Submitted" },
  { value: "reviewed", label: "Under Review" },
  { value: "shortlisted", label: "Shortlisted" },
  { value: "interview", label: "Interview Invited" },
  { value: "hired", label: "Hired / Selected" },
  { value: "rejected", label: "Not Selected" },
];

function MyJobPostsContent() {
  const searchParams = useSearchParams();
  const { user, profile, showToast } = useAuthGate();

  const [postedJobs, setPostedJobs] = useState([]);
  const [applicants, setApplicants] = useState([]);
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
  const [savingAppId, setSavingAppId] = useState(null);

  useEffect(() => {
    if (searchParams.get("post") === "1") {
      setEditingJob(null);
      setFormMode("create");
    }
  }, [searchParams]);

  const loadEmployerWorkspace = useCallback(async () => {
    if (!user?.id) return;
    const jobs = await fetchOwnPostedJobs(user.id);
    setPostedJobs(jobs);
    if (jobs.length > 0) {
      const apps = await fetchEmployerJobApplicants(
        user.id,
        jobs.map((j) => j.slug)
      );
      setApplicants(apps);
    } else {
      setApplicants([]);
    }
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    loadEmployerWorkspace();
  }, [loadEmployerWorkspace]);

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
      employerVerified: profile?.kyc_status === "approved",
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

  const handleUpdateApplicant = async (app) => {
    const draft = draftEdits[app.id] || {};
    const nextStatus = draft.status ?? app.status;
    const nextNote = draft.employer_note ?? (app.employer_note || "");

    setSavingAppId(app.id);
    const { application, error } = await updateJobApplicationStatus({
      applicationId: app.id,
      status: nextStatus,
      employerNote: nextNote,
    });
    setSavingAppId(null);

    if (error) {
      showToast(error);
      return;
    }
    setApplicants((prev) =>
      prev.map((row) => (row.id === application.id ? application : row))
    );
    showToast("Applicant status updated.");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/jobs"
            aria-label="Back to Jobs"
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
            <PlusIcon className="h-3.5 w-3.5" />
            <span>{formMode === "create" ? "Close Form" : "Post a Job"}</span>
          </button>
        </div>
      </div>

      {formMode && (
        <JobFormWithPreview
          key={editingJob?.id || "new-job"}
          mode={formMode}
          employerVerified={profile?.kyc_status === "approved"}
          initialValues={
            formMode === "edit" && editingJob
              ? {
                  title: editingJob.title,
                  employerName: editingJob.employer_name,
                  jobType: editingJob.job_type,
                  campusLocation: editingJob.campus_location,
                  workHours: editingJob.work_hours || "",
                  salaryText: editingJob.salary_text || "",
                  deadline: editingJob.deadline || "",
                  description: editingJob.description || "",
                  requirementsText: Array.isArray(editingJob.requirements)
                    ? editingJob.requirements.join("\n")
                    : "",
                  applicationInstructions:
                    editingJob.application_instructions || "",
                }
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

            return (
              <article key={job.id} className="surface-panel p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="brand">{job.job_type}</Badge>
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
                      <span className="text-slate-300">{job.salary_text}</span>
                    </p>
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
                          const meta = getApplicationStatusMeta(app.status);
                          const draft = draftEdits[app.id] || {};
                          const selectedStatus = draft.status ?? app.status;
                          const noteValue =
                            draft.employer_note ?? (app.employer_note || "");
                          const isBusy = savingAppId === app.id;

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
                                  {app.cv_url && (
                                    <a
                                      href={app.cv_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="btn-secondary border-brand-500/35 px-3 py-1.5 text-[11px] text-brand-300"
                                    >
                                      View CV ↗
                                    </a>
                                  )}
                                </div>
                              </div>

                              <p className="whitespace-pre-line rounded-lg border border-white/[0.06] bg-black/25 p-3 text-xs leading-relaxed text-slate-300">
                                {app.cover_note}
                              </p>

                              {/* Employer Review Controls */}
                              <div className="grid gap-2.5 border-t border-white/[0.06] pt-3 sm:grid-cols-12">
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
                                    placeholder="e.g. Shortlisted for interview on Friday at 10 AM"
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
