import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";
import { UrlFilterBar } from "@/components/filters/UrlFilterBar";
import { JobCard } from "@/components/cards/PublicCards";
import { EmptyState } from "@/components/ui/EmptyState";
import { SafetyBanner } from "@/components/ui/SafetyBanner";
import { PostJobTrigger } from "@/components/jobs/PostJobTrigger";
import { getJobs } from "@/lib/data/publicQueries";
import { BookmarkIcon, BriefcaseIcon, ArrowRightIcon } from "@/components/ui/Icons";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Jobs",
  description:
    "Discover part-time, full-time, remote, freelance, temporary, and internship opportunities around MOUAU, Umudike, and Umuahia.",
};

const JOB_TYPES = [
  "All",
  "Part-time",
  "Full-time",
  "Remote",
  "Freelance",
  "Temporary",
  "Internship",
];

export default async function JobsPage({ searchParams }) {
  const sp = (await searchParams) || {};
  const q = typeof sp.q === "string" ? sp.q : "";
  const type = typeof sp.type === "string" ? sp.type : "All";
  const location = typeof sp.location === "string" ? sp.location : "All Locations";

  const jobs = await getJobs({ q, type, location });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Work, Gigs & Internships"
        title="Jobs & Opportunities"
        description="Explore part-time student jobs, full-time roles, remote contracts, freelance gigs, temporary work, and internships."
        action={<PostJobTrigger />}
      />

      <SafetyBanner
        title="Job Safety Rule"
        message="Never pay anyone money to secure a job or interview. Report any suspicious job advertisement immediately."
      />

      <UrlFilterBar
        initialQ={q}
        initialLocation={location}
        initialCategory={type}
        categoryParamName="type"
        categories={JOB_TYPES}
        searchPlaceholder="Search job titles, employers, skills…"
      />

      {/* Quick Mobile-App Shortcuts */}
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
        <Link
          href="/dashboard/applications"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/[0.1] bg-forest-900/90 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-brand-500/40 hover:text-white"
        >
          <BriefcaseIcon className="h-3.5 w-3.5 text-brand-400" />
          <span>My Applications</span>
        </Link>
        <Link
          href="/dashboard/jobs"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/[0.1] bg-forest-900/90 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-brand-500/40 hover:text-white"
        >
          <span>My Job Posts</span>
        </Link>
        <Link
          href="/dashboard/saved"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/[0.1] bg-forest-900/90 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-brand-500/40 hover:text-white"
        >
          <BookmarkIcon className="h-3.5 w-3.5 text-brand-400" />
          <span>Saved Jobs</span>
        </Link>
        <Link
          href="/opportunities"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/[0.1] bg-forest-900/90 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-brand-500/40 hover:text-white"
        >
          <span>Scholarships &amp; SIWES</span>
          <ArrowRightIcon className="h-3 w-3 text-slate-400" />
        </Link>
      </div>

      {jobs.length === 0 ? (
        <EmptyState
          title="No jobs match your filters"
          description="Try selecting a different job type or clearing your location and keyword filters."
          resetHref="/jobs"
        />
      ) : (
        <div className="space-y-10">
          {jobs.some((j) => !j.is_expired) && (
            <div className="grid gap-5 md:grid-cols-2">
              {jobs
                .filter((j) => !j.is_expired)
                .map((job) => (
                  <JobCard key={job.id} job={job} />
                ))}
            </div>
          )}

          {jobs.some((j) => j.is_expired) && (
            <section className="space-y-4 border-t border-white/[0.08] pt-6">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                  Archived Vacancies
                </p>
                <h2 className="mt-1 text-lg font-bold tracking-tight text-slate-200">
                  Expired / Closed Jobs
                </h2>
              </div>
              <div className="grid gap-5 opacity-80 md:grid-cols-2">
                {jobs
                  .filter((j) => j.is_expired)
                  .map((job) => (
                    <JobCard key={job.id} job={job} />
                  ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
