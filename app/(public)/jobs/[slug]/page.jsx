import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { Badge } from "@/components/ui/Badge";
import { SafetyBanner } from "@/components/ui/SafetyBanner";
import { JobCard } from "@/components/cards/PublicCards";
import { JobDetailActions } from "@/components/jobs/JobDetailActions";
import { getJobBySlug } from "@/lib/data/publicQueries";
import { AlertIcon, ArrowLeftIcon, CheckCircleIcon, ExternalLinkIcon } from "@/components/ui/Icons";
import { extractJobExtras, formatNairaText } from "@/lib/utils/format";

export const dynamic = "force-dynamic";

function renderTextWithLinks(text) {
  const value = String(text || "");
  if (!value) return null;
  const parts = value.split(/(https?:\/\/[^\s]+)/gi);
  return parts.map((part, idx) => {
    if (/^https?:\/\//i.test(part)) {
      return (
        <a
          key={`link-${idx}`}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-brand-400 underline underline-offset-2 hover:text-brand-300 break-all"
        >
          {part}
        </a>
      );
    }
    return <span key={`txt-${idx}`}>{part}</span>;
  });
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const { job } = await getJobBySlug(slug);
  if (!job) return { title: "Job Not Found" };
  return {
    title: `${job.title} — ${job.employer_name}`,
    description: job.description,
  };
}

export default async function JobDetailPage({ params }) {
  const { slug } = await params;
  const { job, related } = await getJobBySlug(slug);

  if (!job) notFound();

  const extras = extractJobExtras(job);
  const isClosed = Boolean(job.is_closed || job.status === "closed");
  const isExpired = Boolean(job.is_expired);
  const closedReason = isClosed
    ? "The employer has closed this vacancy and is no longer taking new applications."
    : isExpired
    ? `The application deadline (${job.deadline}) has passed.`
    : "";

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/jobs"
            aria-label="Back to Jobs"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/[0.1] bg-white/[0.04] text-brand-400 transition hover:bg-white/[0.08] hover:text-brand-300"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Jobs", href: "/jobs" },
              { label: job.title },
            ]}
          />
        </div>
      </div>

      {isExpired && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <AlertIcon className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <div>
            <p className="font-semibold text-white">
              {isClosed ? "This job listing has been closed" : "This job listing has expired"}
            </p>
            <p className="mt-0.5 text-slate-300">{closedReason}</p>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <article className="space-y-6 surface-panel p-5 sm:p-8 lg:col-span-8">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="brand">{job.job_type}</Badge>
            {extras.isExternal && <Badge variant="subtle">External Link</Badge>}
            {(isClosed || isExpired) && <Badge variant="danger">Closed</Badge>}
            <Badge variant="goldSubtle">Deadline: {job.deadline}</Badge>
            <Badge variant="subtle">{job.campus_location}</Badge>
          </div>

          {extras.images.length > 0 && (
            <div className="space-y-2.5">
              <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-forest-950/80">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={extras.images[0]}
                  alt={job.title}
                  className="max-h-[460px] w-full object-contain"
                />
              </div>
              {extras.images.length > 1 && (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {extras.images.slice(1).map((imgUrl, idx) => (
                    <a
                      key={`${imgUrl}-${idx}`}
                      href={imgUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="overflow-hidden rounded-xl border border-white/[0.08] bg-forest-950/80"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imgUrl}
                        alt={`${job.title} image ${idx + 2}`}
                        className="h-36 w-full object-contain"
                      />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}

          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {job.title}
            </h1>
            <p className="mt-2 flex flex-wrap items-center gap-1.5 text-sm font-semibold text-slate-300">
              <span>{job.employer_name}</span>
              {job.employer_verified && (
                <span className="inline-flex items-center gap-1 rounded-full border border-gold-400/35 bg-gold-400/10 px-2.5 py-0.5 text-xs font-semibold text-gold-300">
                  <CheckCircleIcon className="h-3.5 w-3.5" />
                  Verified Employer
                </span>
              )}
            </p>
          </div>

          <div className="grid gap-3 rounded-2xl border border-white/[0.08] bg-forest-950/75 p-4 sm:grid-cols-3 text-xs">
            <div>
              <p className="text-brand-300/70">Compensation</p>
              <p className="mt-1 font-extrabold text-gold-400">
                {formatNairaText(job.salary_text, "Negotiable")}
              </p>
            </div>
            <div>
              <p className="text-brand-300/70">Work Hours</p>
              <p className="mt-1 font-bold text-white">
                {job.work_hours || "Not specified"}
              </p>
            </div>
            <div>
              <p className="text-brand-300/70">Location</p>
              <p className="mt-1 font-bold text-white">{job.campus_location}</p>
            </div>
          </div>

          <div>
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-400">
              Role Description
            </h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-300">
              {renderTextWithLinks(extras.cleanDescription)}
            </p>
          </div>

          {Array.isArray(job.requirements) && job.requirements.length > 0 && (
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-400">
                Requirements
              </h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-300">
                {job.requirements.map((req) => (
                  <li key={req}>{req}</li>
                ))}
              </ul>
            </div>
          )}

          {job.application_instructions && (
            <div className="rounded-2xl border border-brand-700/60 bg-brand-950/70 p-4">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
                Application Instructions
              </h2>
              <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-300">
                {renderTextWithLinks(job.application_instructions)}
              </p>
            </div>
          )}

          {extras.isExternal && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-white/[0.1] bg-forest-950/75 p-4 text-xs leading-relaxed text-slate-300">
              <ExternalLinkIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand-400" />
              <div>
                <p className="font-semibold text-white">External Vacancy Notice</p>
                <p className="mt-0.5">
                  This opportunity is hosted externally{extras.externalHost ? ` on ${extras.externalHost}` : ""}. MOUAU Connect and the member sharing this link do not hire candidates or collect applications on behalf of the external employer.
                </p>
              </div>
            </div>
          )}

          <SafetyBanner
            title="Anti-Scam Reminder"
            message="Legitimate employers on MOUAU Connect never charge application or interview fees."
          />
        </article>

        <aside className="space-y-4 lg:col-span-4">
          <div className="surface-panel p-6">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              Employer &amp; Application
            </h2>
            <p className="mt-3 text-base font-semibold text-white">
              {job.employer_name}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {job.campus_location}
            </p>

            <Suspense fallback={<div className="mt-5 h-24 animate-pulse rounded-xl bg-white/[0.04]" />}>
              <JobDetailActions
                job={job}
                externalApplyUrl={extras.externalApplyUrl}
                externalHost={extras.externalHost}
                isClosedOrExpired={isExpired}
                closedReason={closedReason}
              />
            </Suspense>
          </div>
        </aside>
      </div>

      {related.length > 0 && (
        <section>
          <h2 className="mb-4 text-lg font-bold tracking-tight text-white">
            More Job Opportunities
          </h2>
          <div className="grid gap-5 md:grid-cols-3">
            {related.map((rel) => (
              <JobCard key={rel.id} job={rel} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
