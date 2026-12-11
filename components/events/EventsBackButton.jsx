"use client";

import { useRouter } from "next/navigation";
import { ArrowLeftIcon } from "@/components/ui/Icons";

export function EventsBackButton({ href = "/events", label = "Back", allowAnyInternal = false }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        const referrer = document.referrer;
        try {
          const previous = new URL(referrer);
          const validPrevious = previous.origin === window.location.origin && (
            allowAnyInternal ? previous.pathname !== window.location.pathname : previous.pathname === "/events"
          );
          if (validPrevious) return router.back();
        } catch {}
        router.push(href);
      }}
      aria-label={label}
      className="mb-4 inline-flex h-10 items-center gap-2 rounded-full border border-white/[0.1] bg-white/[0.04] px-3.5 text-sm font-medium text-slate-200 transition hover:border-brand-400/40 hover:text-white"
    >
      <ArrowLeftIcon className="h-4 w-4" />
      <span>{label}</span>
    </button>
  );
}
