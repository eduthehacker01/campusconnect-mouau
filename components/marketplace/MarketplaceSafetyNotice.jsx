"use client";

import { useEffect, useState } from "react";
import { CloseIcon, ShieldIcon, ChevronDownIcon } from "@/components/ui/Icons";

const DISMISS_KEY = "mouau_mp_safety_notice_dismissed_v1";

const SAFETY_TIPS = [
  "Inspect products physically in a safe, public place before making any payment.",
  "Avoid sending deposits or advance payments to unfamiliar sellers.",
  "Confirm every bank transfer directly inside your own banking app before releasing an item.",
  "Never trust payment screenshots or forwarded SMS alerts as proof of payment.",
  "Never share OTPs, passwords, ATM PINs, or sensitive banking information with anyone.",
  "Be cautious of suspicious payment links and sellers or buyers pressuring you to act quickly.",
];

export function MarketplaceSafetyNotice({
  variant = "banner", // "banner" | "detail" | "contact"
  categoryTitle = "",
  categoryMessage = "",
  className = "",
}) {
  const [dismissed, setDismissed] = useState(false);
  const [expanded, setExpanded] = useState(variant === "detail");

  useEffect(() => {
    if (variant !== "banner" || typeof window === "undefined") return;
    try {
      if (window.sessionStorage.getItem(DISMISS_KEY) === "1") {
        setDismissed(true);
      }
    } catch {}
  }, [variant]);

  const handleDismiss = () => {
    setDismissed(true);
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.setItem(DISMISS_KEY, "1");
      } catch {}
    }
  };

  const handleRestore = () => {
    setDismissed(false);
    setExpanded(true);
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.removeItem(DISMISS_KEY);
      } catch {}
    }
  };

  if (variant === "contact") {
    return (
      <div
        role="note"
        className={`rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-3 text-[11px] leading-relaxed text-slate-300 ${className}`}
      >
        <div className="flex items-start gap-2">
          <ShieldIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
          <div className="space-y-1">
            <p className="font-semibold text-amber-300">
              Safe Trade Reminder
            </p>
            <p>
              Inspect items before paying, avoid deposits, confirm transfers in
              your banking app (never trust screenshots/SMS alerts), and never
              share OTPs, passwords, or PINs.
            </p>
            <p className="text-[10px] text-slate-400">
              MOUAU Connect does not receive or hold payments for direct
              buyer–seller transactions.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (variant === "banner" && dismissed) {
    return (
      <div className={`flex justify-end ${className}`}>
        <button
          type="button"
          onClick={handleRestore}
          className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold text-amber-300 transition hover:bg-amber-500/20"
        >
          <ShieldIcon className="h-3.5 w-3.5" />
          <span>Marketplace Safety Tips</span>
        </button>
      </div>
    );
  }

  return (
    <section
      role="note"
      aria-label="Marketplace Safety Notice"
      className={`rounded-2xl border border-amber-500/25 bg-gradient-to-br from-amber-500/[0.07] via-forest-900/90 to-brand-600/[0.06] p-4 shadow-xs sm:p-5 ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/15 text-amber-400"
          >
            <ShieldIcon className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xs font-bold tracking-tight text-amber-300 sm:text-sm">
                Marketplace Safety Notice
              </h2>
              <span className="rounded-full border border-brand-500/30 bg-brand-600/15 px-2 py-0.5 text-[10px] font-semibold text-brand-300">
                Direct Peer-to-Peer Trade
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              <strong className="font-semibold text-white">
                MOUAU Connect does not currently receive or hold payments
              </strong>{" "}
              for direct buyer–seller transactions. Trade carefully and verify
              everything yourself.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {variant === "banner" && (
            <>
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                aria-expanded={expanded}
                className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition hover:bg-white/[0.08]"
              >
                <span>{expanded ? "Hide tips" : "Read tips"}</span>
                <ChevronDownIcon
                  className={`h-3.5 w-3.5 transition-transform ${
                    expanded ? "rotate-180" : ""
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Dismiss safety notice"
                title="Dismiss"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/[0.08] hover:text-white"
              >
                <CloseIcon className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {categoryMessage && (
        <p className="mt-3 rounded-xl border border-brand-500/20 bg-brand-600/[0.08] px-3 py-2 text-xs leading-relaxed text-slate-200">
          <strong className="font-semibold text-brand-300">
            {categoryTitle || "Category Tip"}:
          </strong>{" "}
          {categoryMessage}
        </p>
      )}

      {expanded && (
        <ul className="mt-3 grid gap-1.5 border-t border-white/[0.08] pt-3 text-xs leading-relaxed text-slate-300 sm:grid-cols-2">
          {SAFETY_TIPS.map((tip) => (
            <li key={tip} className="flex items-start gap-2">
              <span
                aria-hidden="true"
                className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400"
              />
              <span>{tip}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
