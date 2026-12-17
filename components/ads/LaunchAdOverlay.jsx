"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  fetchActiveAdsForClient,
  fetchAdSettingsClient,
  recordLaunchAdShown,
  trackAdMetric,
} from "@/lib/data/adsClient";
import {
  AD_REPORT_REASONS,
  resolveAdChatHref,
  resolveAdContactHref,
  sanitizeDestinationUrl,
} from "@/lib/constants/advertising";
import { ReportListingButton } from "@/components/ui/ReportListingButton";
import { ArrowRightIcon, CloseIcon, MapPinIcon, MessageSquareIcon } from "@/components/ui/Icons";

const EXCLUDED_PATH_PREFIXES = [
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/auth",
  "/admin-portal",
  "/dashboard/messages",
  "/dashboard/advertise",
  "/dashboard/admin",
  "/dashboard/products",
  "/dashboard/publish",
  "/dashboard/jobs",
  "/advertise",
];

function isPathExcluded(pathname) {
  if (!pathname) return false;
  return EXCLUDED_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function isUserBusyInFlow() {
  if (typeof document === "undefined") return true;
  if (document.querySelector('[data-ad-block-interrupt="true"]')) return true;
  if (document.querySelector('iframe[src*="paystack"]')) return true;
  const activeTag = document.activeElement?.tagName;
  if (activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT") {
    return true;
  }
  return false;
}

export function LaunchAdOverlay() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isAuthenticated, sessionChecked, openAuthPrompt } = useAuthGate();
  const [ad, setAd] = useState(null);
  const [countdown, setCountdown] = useState(5);
  const [open, setOpen] = useState(false);
  const attemptedSessionRef = useRef(false);
  const recentSubmitUntilRef = useRef(0);

  // Track form submissions so an advert never interrupts someone submitting a form
  useEffect(() => {
    if (typeof document === "undefined") return;
    const onSubmit = () => {
      recentSubmitUntilRef.current = Date.now() + 30_000;
    };
    document.addEventListener("submit", onSubmit, true);
    return () => document.removeEventListener("submit", onSubmit, true);
  }, []);

  useEffect(() => {
    if (!sessionChecked || attemptedSessionRef.current || open) return;
    if (isPathExcluded(pathname)) return;
    if (Date.now() < recentSubmitUntilRef.current) return;

    let cancelled = false;

    const runCheck = async () => {
      // Short settle delay so the underlying page renders first and is visible behind the blur
      await new Promise((r) => setTimeout(r, 250));
      if (cancelled || attemptedSessionRef.current) return;
      if (isPathExcluded(pathname) || isUserBusyInFlow()) return;

      attemptedSessionRef.current = true;

      const settings = await fetchAdSettingsClient();
      if (!settings.fullscreen_enabled || cancelled) return;

      const ads = await fetchActiveAdsForClient({ format: "fullscreen" });
      if (!ads || ads.length === 0 || cancelled) return;

      if (isPathExcluded(pathname) || isUserBusyInFlow()) return;

      const chosen = ads[0];
      setAd(chosen);
      setCountdown(settings.launch_countdown_seconds || 5);
      setOpen(true);

      await recordLaunchAdShown(user?.id || null, chosen.id);
      trackAdMetric(chosen.id, "impression", "launch");
    };

    runCheck();

    return () => {
      cancelled = true;
    };
  }, [sessionChecked, pathname, user?.id, open]);

  useEffect(() => {
    if (!open || countdown <= 0) return;
    const timer = setTimeout(() => {
      setCountdown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [open, countdown]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape" && countdown <= 0) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, countdown]);

  if (!open || !ad) return null;

  const canSkip = countdown <= 0;
  const href = sanitizeDestinationUrl(ad.destination_url);
  const contactHref = resolveAdContactHref(ad.contact_info);
  const chatHref = resolveAdChatHref(ad);
  const primaryHref = href || contactHref;
  const isInternal = primaryHref && primaryHref.startsWith("/");
  const isExternalHttp = primaryHref && /^https?:\/\//i.test(primaryHref);

  const handleCta = () => {
    trackAdMetric(ad.id, "click", "launch");
    setOpen(false);
  };

  const handleMessageAdvertiser = () => {
    if (!chatHref) return;
    trackAdMetric(ad.id, "click", "launch");
    setOpen(false);
    if (!isAuthenticated) {
      openAuthPrompt({
        title: `Message ${ad.advertiser_name || "Advertiser"}`,
        message:
          "Create a free MOUAU Connect account or log in to message this advertiser directly.",
        nextUrl: chatHref,
      });
      return;
    }
    router.push(chatHref);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sponsored Launch Advertisement"
      className="fixed inset-0 z-[95] flex items-center justify-center overflow-y-auto bg-black/40 p-3 backdrop-blur-md sm:p-6"
    >
      <div className="my-auto flex w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-gold-500/35 bg-forest-900 shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
        {/* Top bar: Sponsored pill + Skip Ad countdown */}
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 rounded-md border border-gold-500/40 bg-gold-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-gold-300">
              Sponsored
            </span>
            <span className="truncate text-xs font-medium text-slate-300">
              {ad.advertiser_name}
            </span>
          </div>

          <button
            type="button"
            disabled={!canSkip}
            onClick={() => setOpen(false)}
            aria-label={canSkip ? "Skip Advertisement" : `Skip Ad available in ${countdown} seconds`}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              canSkip
                ? "border border-white/20 bg-white/10 text-white hover:bg-white/20"
                : "cursor-not-allowed border border-white/10 bg-white/[0.04] text-slate-400"
            }`}
          >
            {canSkip ? (
              <>
                <span>Skip Ad</span>
                <CloseIcon className="h-3.5 w-3.5" />
              </>
            ) : (
              <span>Skip Ad in {countdown}s</span>
            )}
          </button>
        </div>

        {/* Advert Creative */}
        <div className="relative flex max-h-[44dvh] min-h-[200px] w-full items-center justify-center overflow-hidden bg-black">
          {ad.image_url && (
            <img
              src={ad.image_url}
              alt={ad.title}
              className="max-h-[44dvh] w-full object-contain"
            />
          )}
        </div>

        {/* Advertiser Info & CTA */}
        <div className="space-y-3 p-4 sm:p-5">
          <div className="flex items-center gap-3">
            {ad.logo_url ? (
              <img
                src={ad.logo_url}
                alt={ad.advertiser_name}
                className="h-10 w-10 shrink-0 rounded-xl border border-white/15 object-cover"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gold-500/35 bg-gold-500/15 text-xs font-bold text-gold-200">
                {(ad.advertiser_name || "AD").slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-white">{ad.title}</p>
              <p className="flex items-center gap-1 truncate text-xs text-slate-400">
                <span>{ad.category}</span>
                {Array.isArray(ad.target_locations) && ad.target_locations.length > 0 && (
                  <>
                    <span>·</span>
                    <MapPinIcon className="h-3 w-3 shrink-0" />
                    <span className="truncate">{ad.target_locations[0]}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <p className="break-words text-xs leading-relaxed text-slate-200 sm:text-sm">
            {ad.description}
          </p>

          {ad.contact_info && (
            <p className="truncate text-xs text-slate-400">
              Contact:{" "}
              {contactHref ? (
                <a
                  href={contactHref}
                  onClick={handleCta}
                  target={/^https?:\/\//i.test(contactHref) ? "_blank" : undefined}
                  rel={/^https?:\/\//i.test(contactHref) ? "noopener noreferrer nofollow" : undefined}
                  className="font-medium text-brand-400 underline underline-offset-2 hover:text-brand-300"
                >
                  {ad.contact_info}
                </a>
              ) : (
                <span className="text-slate-200">{ad.contact_info}</span>
              )}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {chatHref && (
              <button
                type="button"
                onClick={handleMessageAdvertiser}
                className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-gold-500 px-4 py-2.5 text-xs font-bold text-forest-950 transition hover:bg-gold-400 sm:text-sm"
              >
                <MessageSquareIcon className="h-4 w-4 shrink-0" />
                <span className="truncate">Message Advertiser</span>
              </button>
            )}

            {primaryHref ? (
              isInternal ? (
                <Link
                  href={primaryHref}
                  onClick={handleCta}
                  className={
                    chatHref
                      ? "btn-secondary shrink-0 px-3.5 py-2.5 text-xs font-semibold"
                      : "inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-gold-500 px-4 py-2.5 text-xs font-bold text-forest-950 transition hover:bg-gold-400 sm:text-sm"
                  }
                >
                  <span className="truncate">{ad.cta_label || "Learn More"}</span>
                  <ArrowRightIcon className="h-4 w-4 shrink-0" />
                </Link>
              ) : (
                <a
                  href={primaryHref}
                  onClick={handleCta}
                  target={isExternalHttp ? "_blank" : undefined}
                  rel={isExternalHttp ? "noopener noreferrer nofollow" : undefined}
                  className={
                    chatHref
                      ? "btn-secondary shrink-0 px-3.5 py-2.5 text-xs font-semibold"
                      : "inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-gold-500 px-4 py-2.5 text-xs font-bold text-forest-950 transition hover:bg-gold-400 sm:text-sm"
                  }
                >
                  <span className="truncate">
                    {href ? ad.cta_label || "Learn More" : "Contact Directly"}
                  </span>
                  <ArrowRightIcon className="h-4 w-4 shrink-0" />
                </a>
              )
            ) : (
              !chatHref && (
                <button
                  type="button"
                  disabled={!canSkip}
                  onClick={() => setOpen(false)}
                  className="btn-secondary flex-1"
                >
                  {canSkip ? "Continue to MOUAU Connect" : `Wait ${countdown}s…`}
                </button>
              )
            )}

            <ReportListingButton
              targetType="advertisement"
              targetId={ad.id}
              targetTitle={ad.title}
              reportedUserId={ad.advertiser_id || null}
              dialogTitle="Report Advertisement"
              label="Report Ad"
              reasons={AD_REPORT_REASONS}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-xs font-medium text-slate-300 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-200"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
