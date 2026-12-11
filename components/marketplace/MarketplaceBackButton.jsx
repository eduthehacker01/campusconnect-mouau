"use client";

import { useRouter } from "next/navigation";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import { ArrowLeftIcon } from "@/components/ui/Icons";

const PREV_NON_MARKETPLACE_KEY = "mouau_prev_non_marketplace_url";
const LAST_MARKETPLACE_KEY = "mouau_last_marketplace_url";

export function rememberMarketplaceUrl(url) {
  if (typeof window === "undefined" || !url) return;
  const safe = sanitizeNextUrl(url, "");
  if (safe && (safe === "/marketplace" || safe.startsWith("/marketplace?"))) {
    try {
      window.sessionStorage.setItem(LAST_MARKETPLACE_KEY, safe);
    } catch {}
  }
}

export function MarketplaceBackButton({
  mode = "to-marketplace",
  fallbackHref,
  explicitHref = "",
  onBack,
  confirmMessage = "",
  ariaLabel = "Back",
  label = "",
  className = "",
}) {
  const router = useRouter();
  const resolvedFallback =
    fallbackHref || (mode === "marketplace-home" ? "/" : "/marketplace");

  const handleClick = () => {
    if (confirmMessage && typeof window !== "undefined") {
      if (!window.confirm(confirmMessage)) return;
    }

    if (typeof onBack === "function") {
      onBack();
      return;
    }

    if (explicitHref) {
      router.push(sanitizeNextUrl(explicitHref, resolvedFallback));
      return;
    }

    if (typeof window === "undefined") {
      router.push(resolvedFallback);
      return;
    }

    if (mode === "marketplace-home") {
      try {
        const stored = window.sessionStorage.getItem(PREV_NON_MARKETPLACE_KEY);
        const safeStored = stored ? sanitizeNextUrl(stored, "") : "";
        if (
          safeStored &&
          safeStored !== "/marketplace" &&
          !safeStored.startsWith("/marketplace/")
        ) {
          router.push(safeStored);
          return;
        }
      } catch {}

      try {
        if (document.referrer) {
          const refUrl = new URL(document.referrer);
          if (refUrl.origin === window.location.origin) {
            const refPath = `${refUrl.pathname}${refUrl.search || ""}`;
            const safeRef = sanitizeNextUrl(refPath, "");
            if (
              safeRef &&
              safeRef !== "/marketplace" &&
              !safeRef.startsWith("/marketplace/")
            ) {
              router.push(safeRef);
              return;
            }
          }
        }
      } catch {}

      router.push(sanitizeNextUrl(resolvedFallback, "/"));
      return;
    }

    if (mode === "to-marketplace") {
      try {
        const stored = window.sessionStorage.getItem(LAST_MARKETPLACE_KEY);
        const safeStored = stored ? sanitizeNextUrl(stored, "") : "";
        if (
          safeStored &&
          (safeStored === "/marketplace" || safeStored.startsWith("/marketplace?"))
        ) {
          router.push(safeStored);
          return;
        }
      } catch {}
    }

    router.push(sanitizeNextUrl(resolvedFallback, "/marketplace"));
  };

  if (label) {
    return (
      <button
        type="button"
        onClick={handleClick}
        aria-label={ariaLabel}
        className={`inline-flex min-h-[38px] items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.04] px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-brand-500/40 hover:bg-white/[0.08] hover:text-white active:scale-95 ${className}`}
      >
        <ArrowLeftIcon className="h-4 w-4 shrink-0 text-brand-400" />
        <span className="truncate">{label}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={ariaLabel}
      title={ariaLabel}
      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.04] text-slate-200 transition hover:border-brand-500/40 hover:bg-white/[0.08] hover:text-white active:scale-95 sm:h-9 sm:w-9 ${className}`}
    >
      <ArrowLeftIcon className="h-4 w-4" />
    </button>
  );
}
