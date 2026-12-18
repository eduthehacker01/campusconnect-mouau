"use client";

import { useRouter } from "next/navigation";
import { ArrowLeftIcon } from "@/components/ui/Icons";

export function ExploreBackButton({
  fallbackHref,
  forceHref = "",
  label = "Back",
}) {
  const router = useRouter();

  const handleBack = () => {
    if (forceHref) {
      router.push(forceHref);
      return;
    }
    if (typeof window !== "undefined" && document.referrer) {
      try {
        const previous = new URL(document.referrer);
        if (
          window.history.length > 1 &&
          previous.origin === window.location.origin &&
          previous.href !== window.location.href
        ) {
          router.back();
          return;
        }
      } catch {
        // Use the section listing when browser history has no safe in-app destination.
      }
    }
    router.push(fallbackHref);
  };

  return (
    <button
      type="button"
      onClick={handleBack}
      aria-label="Go back"
      title="Go back"
      className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.04] px-3.5 text-xs font-semibold text-slate-200 transition hover:border-brand-500/40 hover:bg-white/[0.08] hover:text-white active:scale-95"
    >
      <ArrowLeftIcon className="h-4 w-4 shrink-0 text-brand-400" />
      <span>{label}</span>
    </button>
  );
}
