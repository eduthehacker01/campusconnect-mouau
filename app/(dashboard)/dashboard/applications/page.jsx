"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  fetchOwnJobApplications,
  withdrawJobApplication,
  publishJobListing,
  fetchOwnPostedJobs,
  deletePostedJob,
} from "@/lib/data/workflowsClient";
import { USER_LOCATIONS } from "@/lib/constants/accountCategories";
import { INPUT_CLASS } from "@/lib/utils/format";
import { Badge } from "@/components/ui/Badge";
import { AlertIcon, BriefcaseIcon, PlusIcon } from "@/components/ui/Icons";

const JOB_TYPES = [
  "Part-time",
  "Full-time",
  "Remote",
  "Freelance",
  "Temporary",
  "Internship",
];

function ApplicationsAndJobsContent() {
  const searchParams = useSearchParams();
  const { user, profile, showToast } = useAuthGate();

  const [applications, setApplications] = useState([]);
  const [postedJobs, setPostedJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showPostForm, setShowPostForm] = useState(
    searchParams.get("post") === "1"
  );

  const [form, setForm] = useState({
    title: "",
    employerName: "",
    jobType: JOB_TYPES[0],
    campusLocation: USER_LOCATIONS[0],
    workHours: "Flexible student shifts",
    salaryText: "",
    deadline: "",
    description: "",
    requirementsText: "",
  });
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (searchParams.get("post") === "1") setShowPostForm(true);
  }, [searchParams]);

  useEffect(() => {
    if (profile?.full_name && !form.employerName) {
      setForm((p) => ({ ...p, employerName: profile.full_name }));
    }
  }, [profile?.full_name, form.employerName]);

  useEffect(() => {
    let mounted = true;
    if (!user?.id) return;
    Promise.all([
      fetchOwnJobApplications(user.id),
      fetchOwnPostedJobs(user.id),
    ]).then(([apps, jobs]) => {
      if (!mounted) return;
      setApplications(apps);
      setPostedJobs(jobs);
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const handlePublishJob = async (e) => {
    e.preventDefault();
    setError("");
    if (!user?.id) return;

    setPosting(true);
    const { job, error: pubErr } = await publishJobListing({
      userId: user.id,
      employerName: form.employerName,
      employerVerified: profile?.kyc_status === "approved",
      title: form.title,
      jobType: form.jobType,
      campusLocation: form.campusLocation,
      workHours: form.workHours,
      salaryText: form.salaryText,
      deadline: form.deadline,
      description: form.description,
      requirementsText: form.requirementsText,
    });
    setPosting(false);

    if (pubErr) {
      setError(pubErr);
      return;
    }

    setPostedJobs((prev) => [job, ...prev]);
    setForm({
      title: "",
      employerName: profile?.full_name || "",
      jobType: JOB_TYPES[0],
      campusLocation: USER_LOCATIONS[0],
      workHours: "Flexible student shifts",
      salaryText: "",
      deadline: "",
      description: "",
      requirementsText: "",
    });
    setShowPostForm(false);
    showToast("Job posted live on MOUAU Connect!");
  };

  const handleDeleteJob = async (jobId) => {
    if (!user?.id) return;
    const { error: delErr } = await deletePostedJob(jobId, user.id);
    if (delErr) {
      showToast(delErr);
      return;
    }
    setPostedJobs((prev) => prev.filter((j) => j.id !== jobId));
    showToast("Job listing deleted.");
  };

  const handleWithdraw = async (appId) => {
    if (!user?.id) return;
    const { error: wdErr } = await withdrawJobApplication(appId, user.id);
    if (wdErr) {
      showToast(wdErr);
      return;
    }
    setApplications((prev) => prev.filter((a) => a.id !== appId));
    showToast("Application withdrawn.");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
            Work & Internships
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
            Jobs & Applications
          </h1>
        </div>
        <div className="flex gap-2">
          <Link href="/jobs" className="btn-secondary">
            Browse Jobs
          </Link>
          <button
            type="button"
            onClick={() => setShowPostForm((v) => !v)}
            className="btn-primary"
          >
            <PlusIcon className="h-3.5 w-3.5" />
            <span>{showPostForm ? "Close Form" : "Post a Job"}</span>
          </button>
        </div>
      </div>

      {/* Post a Job Form */}
      {showPostForm && (
        <form
          onSubmit={handlePublishJob}
          className="surface-panel space-y-4 p-6"
          noValidate
        >
          <h2 className="text-sm font-semibold text-white">
            Publish a Job Opportunity
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Job Title <span className="text-rose-400">*</span>
              </label>
              <input
                value={form.title}
                onChange={(e) =>
                  setForm((p) => ({ ...p, title: e.target.value }))
                }
                placeholder="e.g. Part-Time Graphics Designer"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Employer / Business Name <span className="text-rose-400">*</span>
              </label>
              <input
                value={form.employerName}
                onChange={(e) =>
                  setForm((p) => ({ ...p, employerName: e.target.value }))
                }
                placeholder="e.g. Umudike Print Studio"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Job Type
              </label>
              <select
                value={form.jobType}
                onChange={(e) =>
                  setForm((p) => ({ ...p, jobType: e.target.value }))
                }
                className={INPUT_CLASS}
              >
                {JOB_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Location
              </label>
              <select
                value={form.campusLocation}
                onChange={(e) =>
                  setForm((p) => ({ ...p, campusLocation: e.target.value }))
                }
                className={INPUT_CLASS}
              >
                {USER_LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Compensation
              </label>
              <input
                value={form.salaryText}
                onChange={(e) =>
                  setForm((p) => ({ ...p, salaryText: e.target.value }))
                }
                placeholder="e.g. ₦50,000 / month"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Work Hours
              </label>
              <input
                value={form.workHours}
                onChange={(e) =>
                  setForm((p) => ({ ...p, workHours: e.target.value }))
                }
                placeholder="e.g. 15 hrs/week (Flexible)"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Application Deadline
              </label>
              <input
                value={form.deadline}
                onChange={(e) =>
                  setForm((p) => ({ ...p, deadline: e.target.value }))
                }
                placeholder="e.g. 30 Dec 2026"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Role Description <span className="text-rose-400">*</span>
            </label>
            <textarea
              rows={3}
              maxLength={1200}
              value={form.description}
              onChange={(e) =>
                setForm((p) => ({ ...p, description: e.target.value }))
              }
              placeholder="Describe the responsibilities, ideal candidate, and how applicants will work…"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Key Requirements (one per line, optional)
            </label>
            <textarea
              rows={2}
              value={form.requirementsText}
              onChange={(e) =>
                setForm((p) => ({ ...p, requirementsText: e.target.value }))
              }
              placeholder={"Good communication skills\nAvailable 3 days a week around MOUAU"}
              className={INPUT_CLASS}
            />
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
            >
              <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-white/[0.06] pt-4">
            <button
              type="button"
              onClick={() => setShowPostForm(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={posting} className="btn-primary px-6">
              {posting ? "Publishing…" : "Publish Job"}
            </button>
          </div>
        </form>
      )}

      {/* Jobs You Posted */}
      {postedJobs.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-white">
            Jobs You Posted ({postedJobs.length})
          </h2>
          <div className="grid gap-3.5 sm:grid-cols-2">
            {postedJobs.map((job) => (
              <article key={job.id} className="surface-panel p-5">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="brand">{job.job_type}</Badge>
                  <span className="text-[11px] text-slate-400">
                    {job.salary_text}
                  </span>
                </div>
                <Link
                  href={`/jobs/${job.slug}`}
                  className="mt-2.5 block text-sm font-semibold text-white transition hover:text-brand-300"
                >
                  {job.title}
                </Link>
                <p className="mt-0.5 text-xs text-slate-400">
                  {job.employer_name} · {job.campus_location}
                </p>
                <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3">
                  <Link
                    href={`/jobs/${job.slug}`}
                    className="btn-secondary px-3 py-1.5"
                  >
                    View Live
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleDeleteJob(job.id)}
                    className="btn-danger px-3 py-1.5"
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Submitted Applications */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-white">
          My Job Applications ({applications.length})
        </h2>

        {loading ? (
          <div className="surface-panel p-6 text-xs text-slate-400">
            Loading your job applications…
          </div>
        ) : applications.length === 0 ? (
          <div className="surface-panel p-8 text-center">
            <BriefcaseIcon className="mx-auto h-6 w-6 text-slate-500" />
            <p className="mt-2 text-sm font-semibold text-white">
              No job applications yet
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Explore part-time, remote, and internship roles around MOUAU and
              Umudike and apply directly through the platform.
            </p>
            <Link href="/jobs" className="btn-primary mt-4 inline-flex">
              Explore Job Opportunities
            </Link>
          </div>
        ) : (
          <div className="space-y-3.5">
            {applications.map((app) => (
              <article key={app.id} className="surface-panel p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="brand">{app.status}</Badge>
                      <span className="text-[11px] text-slate-500">
                        Applied{" "}
                        {new Date(app.created_at).toLocaleDateString("en-NG", {
                          dateStyle: "medium",
                        })}
                      </span>
                    </div>
                    <Link
                      href={`/jobs/${app.job_slug}`}
                      className="mt-2 block text-base font-semibold text-white transition hover:text-brand-300"
                    >
                      {app.job_title}
                    </Link>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {app.employer_name} · {app.campus_location}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      href={`/jobs/${app.job_slug}`}
                      className="btn-secondary px-3 py-1.5"
                    >
                      View Job
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleWithdraw(app.id)}
                      className="btn-danger px-3 py-1.5"
                    >
                      Withdraw
                    </button>
                  </div>
                </div>

                <p className="mt-3 rounded-lg border border-white/[0.06] bg-forest-950/60 p-3 text-xs leading-relaxed text-slate-300">
                  {app.cover_note}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function DashboardApplicationsPage() {
  return (
    <Suspense
      fallback={
        <div className="surface-panel p-6 text-xs text-slate-400">
          Loading jobs & applications…
        </div>
      }
    >
      <ApplicationsAndJobsContent />
    </Suspense>
  );
}
