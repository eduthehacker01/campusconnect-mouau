"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  fetchOwnJobApplications,
  fetchOwnPostedJobs,
  getApplicationStatusMeta,
  withdrawJobApplication,
} from "@/lib/data/workflowsClient";
import { Badge } from "@/components/ui/Badge";
import { ArrowLeftIcon, BriefcaseIcon } from "@/components/ui/Icons";

function ApplicationsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, showToast } = useAuthGate();

  const wantsPostRedirect = searchParams.get("post") === "1";

  const [applications, setApplications] = useState([]);
  const [postedCount, setPostedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [confirmWithdrawId, setConfirmWithdrawId] = useState(null);
  const [withdrawingId, setWithdrawingId] = useState(null);

  useEffect(() => {
    if (wantsPostRedirect) {
      router.replace("/dashboard/jobs?post=1");
    }
  }, [wantsPostRedirect, router]);

  const loadApplications = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    const [apps, posted] = await Promise.all([
      fetchOwnJobApplications(user.id),
      fetchOwnPostedJobs(user.id),
    ]);
    setApplications(apps);
    setPostedCount(posted.length);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    if (wantsPostRedirect) return;
    loadApplications();
  }, [wantsPostRedirect, loadApplications]);

  const stats = useMemo(() => {
    let shortlistedOrInterview = 0;
    let hired = 0;
    for (const app of applications) {
      const st = String(app.status || "submitted").toLowerCase();
      if (st === "shortlisted" || st === "interview" || st === "reviewed") {
        shortlistedOrInterview += 1;
      } else if (st === "hired") {
        hired += 1;
      }
    }
    return {
      total: applications.length,
      activeProgress: shortlistedOrInterview,
      hired,
    };
  }, [applications]);

  const handleWithdraw = async (applicationId) => {
    if (!user?.id) return;
    setWithdrawingId(applicationId);
    const { error } = await withdrawJobApplication(applicationId, user.id);
    setWithdrawingId(null);

    if (error) {
      showToast(error.message || "Could not withdraw application.", "error");
      return;
    }

    setConfirmWithdrawId(null);
    setApplications((prev) => prev.filter((item) => item.id !== applicationId));
    showToast("Application withdrawn.", "info");
  };

  if (wantsPostRedirect) {
    return (
      <div className="surface-panel p-6 text-xs text-slate-400">
        Opening Employer Job Posts…
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/jobs"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-brand-400 transition hover:text-brand-300"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5" />
            <span>Back to Jobs</span>
          </Link>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-400">
            Job Seeker Workspace
          </p>
          <h1 className="mt-1 text-xl font-bold text-white sm:text-2xl">
            My Job Applications
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Track status updates and employer feedback for jobs you applied to.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/dashboard/saved" className="btn-secondary">
            Saved Jobs
          </Link>
          <Link href="/dashboard/jobs" className="btn-secondary">
            <BriefcaseIcon className="h-3.5 w-3.5" />
            <span>
              {postedCount > 0 ? `My Job Posts (${postedCount})` : "Post / Manage Jobs"}
            </span>
          </Link>
          <Link href="/jobs" className="btn-primary">
            Explore Jobs
          </Link>
        </div>
      </div>

      {/* Compact Stats */}
      {!loading && applications.length > 0 && (
        <div className="grid grid-cols-3 gap-2.5">
          <div className="surface-panel px-3.5 py-2.5">
            <p className="text-[11px] text-slate-400">Submitted</p>
            <p className="mt-0.5 text-lg font-bold text-white">{stats.total}</p>
          </div>
          <div className="surface-panel px-3.5 py-2.5">
            <p className="text-[11px] text-slate-400">In Progress</p>
            <p className="mt-0.5 text-lg font-bold text-brand-400">
              {stats.activeProgress}
            </p>
          </div>
          <div className="surface-panel px-3.5 py-2.5">
            <p className="text-[11px] text-slate-400">Selected</p>
            <p className="mt-0.5 text-lg font-bold text-gold-400">{stats.hired}</p>
          </div>
        </div>
      )}

      {/* Applications List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((idx) => (
            <div
              key={idx}
              className="surface-panel h-36 animate-pulse border-white/[0.06] bg-forest-900/40"
            />
          ))}
        </div>
      ) : applications.length === 0 ? (
        <div className="surface-panel p-8 text-center">
          <p className="text-sm font-semibold text-white">
            You haven&apos;t applied for any jobs yet
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
            Browse verified campus jobs, remote contracts, and internships around
            Umudike and submit your application directly.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link href="/jobs" className="btn-primary">
              Browse Open Jobs
            </Link>
            <Link href="/dashboard/saved" className="btn-secondary">
              View Saved Jobs
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-3.5">
          {applications.map((app) => {
            const statusMeta = getApplicationStatusMeta(app.status);
            const isConfirming = confirmWithdrawId === app.id;
            const isBusy = withdrawingId === app.id;

            return (
              <article key={app.id} className="surface-panel p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                      <span className="text-[11px] text-slate-400">
                        Applied{" "}
                        {new Date(app.created_at).toLocaleDateString("en-NG", {
                          dateStyle: "medium",
                        })}
                      </span>
                      {app.updated_at && app.updated_at !== app.created_at && (
                        <span className="text-[11px] text-slate-500">
                          · Updated{" "}
                          {new Date(app.updated_at).toLocaleDateString("en-NG", {
                            dateStyle: "medium",
                          })}
                        </span>
                      )}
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

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/jobs/${app.job_slug}`}
                      className="btn-secondary px-3 py-1.5"
                    >
                      View Job
                    </Link>
                    {!isConfirming ? (
                      <button
                        type="button"
                        onClick={() => setConfirmWithdrawId(app.id)}
                        className="btn-danger px-3 py-1.5"
                      >
                        Withdraw
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleWithdraw(app.id)}
                          className="btn-danger px-3 py-1.5"
                        >
                          {isBusy ? "Withdrawing…" : "Confirm"}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmWithdrawId(null)}
                          className="btn-secondary px-2.5 py-1.5"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Employer Status Feedback */}
                {app.employer_note && (
                  <div className="mt-3 rounded-lg border border-brand-500/25 bg-brand-500/10 p-3 text-xs text-slate-100">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-brand-300">
                      Update from {app.employer_name}
                    </p>
                    <p className="mt-1 leading-relaxed text-slate-200">
                      {app.employer_note}
                    </p>
                  </div>
                )}

                {/* Submitted Details */}
                {(app.applicant_phone || app.portfolio_url || app.cv_url) && (
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-300">
                    {app.applicant_phone && (
                      <span className="text-slate-400">
                        Phone: <span className="text-slate-200">{app.applicant_phone}</span>
                      </span>
                    )}
                    {app.cv_url && (
                      <a
                        href={app.cv_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-brand-400 underline-offset-2 hover:underline"
                      >
                        View Uploaded CV ↗
                      </a>
                    )}
                    {app.portfolio_url && (
                      <a
                        href={app.portfolio_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-brand-400 underline-offset-2 hover:underline"
                      >
                        Portfolio Link ↗
                      </a>
                    )}
                  </div>
                )}

                {/* Cover Note */}
                <div className="mt-3 rounded-lg border border-white/[0.06] bg-forest-950/60 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Your Cover Note
                  </p>
                  <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-300">
                    {app.cover_note}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function DashboardApplicationsPage() {
  return (
    <Suspense
      fallback={
        <div className="surface-panel p-6 text-xs text-slate-400">
          Loading your job applications…
        </div>
      }
    >
      <ApplicationsContent />
    </Suspense>
  );
}
