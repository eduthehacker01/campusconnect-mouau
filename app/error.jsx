"use client";

import Link from "next/link";
import { AlertIcon } from "@/components/ui/Icons";

export default function GlobalError({ error, reset }) {
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-12">
      <div className="surface-panel max-w-md p-8 text-center shadow-2xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-300">
          <AlertIcon className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-white">
          Something went wrong
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          We ran into an unexpected error while loading this page. Your browsing
          session is safe — try again or return to the public homepage.
        </p>
        {process.env.NODE_ENV === "development" && error?.message && (
          <p className="mt-3 rounded-lg border border-white/[0.08] bg-forest-950 p-2.5 text-left font-mono text-[11px] text-rose-300">
            {error.message}
          </p>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <button type="button" onClick={() => reset()} className="btn-primary">
            Try Again
          </button>
          <Link href="/" className="btn-secondary">
            Return Home
          </Link>
        </div>
      </div>
    </div>
  );
}
