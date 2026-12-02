"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  fetchOwnJobApplications,
  withdrawJobApplication,
} from "@/lib/data/workflowsClient";
import { Badge } from "@/components/ui/Badge";
import { BriefcaseIcon } from "@/components/ui/Icons";

export default function DashboardApplicationsPage() {
  const { user, showToast } = useAuthGate();
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    if (!user?.id) return;
    fetchOwnJobApplications(user.id).then((rows) => {
      if (!mounted) return;
      setApplications(rows);
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const handleWithdraw = async (appId) => {
    if (!user?.id) return;
    const { error } = await withdrawJobApplication(appId, user.id);
    if (error) {
      showToast(error);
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
            My Job Applications
          </h1>
        </div>
        <Link href="/jobs" className="btn-primary">
          Browse Jobs
        </Link>
      </div>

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
    </div>
  );
}
