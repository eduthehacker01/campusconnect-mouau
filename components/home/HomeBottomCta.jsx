"use client";

import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";

export function HomeBottomCta() {
  const { isAuthenticated, profile, user } = useAuthGate();

  if (isAuthenticated) {
    const firstName = (
      profile?.full_name ||
      user?.user_metadata?.full_name ||
      ""
    ).split(" ")[0];

    return (
      <section className="relative overflow-hidden rounded-2xl border border-brand-500/25 bg-forest-900 p-7 text-center sm:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_60%_at_50%_0%,rgba(29,157,33,0.16),transparent)]"
        />
        <div className="relative z-10">
          <span className="inline-flex rounded-full border border-brand-500/30 bg-brand-600/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-brand-300">
            MOUAU Connect Member
          </span>
          <h2 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {firstName
              ? `Welcome back, ${firstName}!`
              : "Welcome back to MOUAU Connect!"}
          </h2>
          <p className="mx-auto mt-2.5 max-w-xl text-xs leading-relaxed text-slate-300 sm:text-sm">
            Manage your profile, check messages, track job applications and
            event RSVPs, or publish a product, job, event, or service for the
            MOUAU & Umudike community.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/dashboard" className="btn-primary px-6 py-2.5 text-sm">
              Open Dashboard
            </Link>
            <Link
              href="/dashboard/publish"
              className="btn-secondary px-6 py-2.5 text-sm"
            >
              Publish Listing
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="relative overflow-hidden rounded-2xl border border-brand-500/25 bg-forest-900 p-7 text-center sm:p-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_60%_at_50%_0%,rgba(29,157,33,0.16),transparent)]"
      />
      <div className="relative z-10">
        <span className="inline-flex rounded-full border border-brand-500/30 bg-brand-600/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-brand-300">
          Free Community Account
        </span>
        <h2 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Ready to Connect, Sell, Apply, or Join Communities?
        </h2>
        <p className="mx-auto mt-2.5 max-w-xl text-xs leading-relaxed text-slate-300 sm:text-sm">
          Browsing MOUAU Connect is always open to everyone. Create a free
          account when you want to message sellers, apply for jobs, RSVP to
          events, follow bloggers, or publish your own listings.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/signup" className="btn-primary px-6 py-2.5 text-sm">
            Create Free Account
          </Link>
          <Link href="/login" className="btn-secondary px-6 py-2.5 text-sm">
            Log In
          </Link>
        </div>
      </div>
    </section>
  );
}
