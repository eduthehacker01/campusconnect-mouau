"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
import { AdMediaSlideshow } from "@/components/ads/AdMediaSlideshow";
import { ArrowRightIcon, CloseIcon, MapPinIcon, MessageSquareIcon } from "@/components/ui/Icons";

const AD_INTERVAL_MS = 20 * 60 * 1000; // 20 minutes between ads
const STALE_DUE_THRESHOLD_MS = 60 * 60 * 1000; // Re-arm 20m window on fresh return > 1h later
const SCHEDULE_STORAGE_PREFIX = "mouau_launch_ad_schedule_v2";
const JUST_PUBLISHED_AD_KEY = "mouau_just_published_ad_v1";

const EXCLUDED_PATH_PREFIXES = [
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/auth",
  "/admin-portal",
  "/dashboard/messages",
  "/dashboard/profile",
  "/dashboard/account",
  "/dashboard/advertise",
  "/dashboard/admin",
  "/dashboard/products",
  "/dashboard/publish",
  "/dashboard/jobs",
  "/advertise",
];

function isPathExcluded(pathname, ownUsername = "") {
  if (!pathname) return false;
  if (
    EXCLUDED_PATH_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    )
  ) {
    return true;
  }
  if (ownUsername) {
    const cleanOwn = String(ownUsername).trim().toLowerCase();
    const lowerPath = pathname.toLowerCase();
    if (lowerPath === `/people/${cleanOwn}` || lowerPath.startsWith(`/people/${cleanOwn}/`)) {
      return true;
    }
  }
  return false;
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

function getScheduleKey(userId) {
  return userId ? `${SCHEDULE_STORAGE_PREFIX}:${userId}` : `${SCHEDULE_STORAGE_PREFIX}:guest`;
}

function readSchedule(userId) {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(getScheduleKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      nextDueAt: Number(parsed.nextDueAt || 0),
      lastAdId: parsed.lastAdId || null,
      nextIndex: Math.max(0, Number(parsed.nextIndex || 0)),
    };
  } catch {
    return null;
  }
}

function writeSchedule(userId, schedule) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(getScheduleKey(userId), JSON.stringify(schedule));
  } catch {}
}

function pickNextChronologicalAd(ads, schedule) {
  if (!Array.isArray(ads) || ads.length === 0) return { chosen: null, nextIndex: 0 };
  if (schedule?.lastAdId) {
    const lastPos = ads.findIndex((item) => item.id === schedule.lastAdId);
    if (lastPos >= 0) {
      const nextPos = (lastPos + 1) % ads.length;
      return { chosen: ads[nextPos], nextIndex: (nextPos + 1) % ads.length };
    }
  }
  const idx = Math.max(0, Number(schedule?.nextIndex || 0)) % ads.length;
  return { chosen: ads[idx], nextIndex: (idx + 1) % ads.length };
}

export function LaunchAdOverlay() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, profile, isAuthenticated, sessionChecked, openAuthPrompt } = useAuthGate();
  const [ad, setAd] = useState(null);
  const [countdown, setCountdown] = useState(5);
  const [open, setOpen] = useState(false);
  const [scheduleTick, setScheduleTick] = useState(0);
  const checkingRef = useRef(false);
  const recentSubmitUntilRef = useRef(0);
  const initializedUserRef = useRef("");
  const pendingSwipeAdRef = useRef(false);
  const ownUsername = profile?.username || user?.user_metadata?.username || "";

  // Track form submissions so an advert never interrupts someone submitting a form
  useEffect(() => {
    if (typeof document === "undefined") return;
    const onSubmit = () => {
      recentSubmitUntilRef.current = Date.now() + 30_000;
    };
    const onChatState = () => {
      setScheduleTick((t) => t + 1);
    };
    const onAdPublished = () => {
      setScheduleTick((t) => t + 1);
    };
    const onDatingSwipeAd = () => {
      pendingSwipeAdRef.current = true;
      setScheduleTick((t) => t + 1);
    };
    document.addEventListener("submit", onSubmit, true);
    window.addEventListener("mouau-chat-state-change", onChatState);
    window.addEventListener("mouau-ad-published", onAdPublished);
    window.addEventListener("mouau-dating-swipe-ad", onDatingSwipeAd);
    return () => {
      document.removeEventListener("submit", onSubmit, true);
      window.removeEventListener("mouau-chat-state-change", onChatState);
      window.removeEventListener("mouau-ad-published", onAdPublished);
      window.removeEventListener("mouau-dating-swipe-ad", onDatingSwipeAd);
    };
  }, []);

  // Initialize / normalize the 20-minute schedule once per page load so refreshing never pops ads immediately
  useEffect(() => {
    if (!sessionChecked || typeof window === "undefined") return;
    const userKey = user?.id || "guest";
    if (initializedUserRef.current === userKey) return;
    initializedUserRef.current = userKey;

    const now = Date.now();
    const existing = readSchedule(user?.id || null);
    if (!existing || !Number.isFinite(existing.nextDueAt) || existing.nextDueAt <= 0) {
      writeSchedule(user?.id || null, {
        nextDueAt: now + AD_INTERVAL_MS,
        lastAdId: existing?.lastAdId || null,
        nextIndex: existing?.nextIndex || 0,
      });
      return;
    }

    // If the user returned after >1h away, or hit Refresh after timer expired, reset a fresh 20m window
    const isReload =
      typeof performance !== "undefined" &&
      performance.getEntriesByType?.("navigation")?.[0]?.type === "reload";
    if (
      now - existing.nextDueAt > STALE_DUE_THRESHOLD_MS ||
      (isReload && now >= existing.nextDueAt)
    ) {
      writeSchedule(user?.id || null, {
        nextDueAt: now + AD_INTERVAL_MS,
        lastAdId: existing.lastAdId || null,
        nextIndex: existing.nextIndex || 0,
      });
    }
  }, [sessionChecked, user?.id]);

  const attemptShowDueAd = useCallback(async () => {
    if (!sessionChecked || open || checkingRef.current) return;
    if (isPathExcluded(pathname, ownUsername)) return;
    if (Date.now() < recentSubmitUntilRef.current) return;
    if (isUserBusyInFlow()) return;

    const userId = user?.id || null;
    const schedule = readSchedule(userId);
    const now = Date.now();

    // Check if an advert was just published live so it appears immediately once,
    // then starts the 20-minute rotation cycle alongside all other adverts.
    let justPublished = null;
    try {
      const rawJust = window.localStorage.getItem(JUST_PUBLISHED_AD_KEY);
      if (rawJust) {
        const parsed = JSON.parse(rawJust);
        const pubAge = now - Number(parsed?.publishedAt || 0);
        const camp = parsed?.campaign;
        const supportsLaunch =
          camp &&
          (camp.format === "fullscreen" ||
            (Array.isArray(camp.placements) && camp.placements.includes("launch")));
        const startsAtMs = camp?.starts_at ? new Date(camp.starts_at).getTime() : 0;
        const isStarted = !Number.isFinite(startsAtMs) || startsAtMs <= now + 5000;
        if (camp?.id && pubAge < 15 * 60 * 1000 && supportsLaunch && isStarted) {
          justPublished = camp;
        } else if (pubAge >= 15 * 60 * 1000 || !supportsLaunch) {
          window.localStorage.removeItem(JUST_PUBLISHED_AD_KEY);
        }
      }
    } catch {}

    if (justPublished) {
      checkingRef.current = true;
      try {
        window.localStorage.removeItem(JUST_PUBLISHED_AD_KEY);
        const settings = await fetchAdSettingsClient();
        if (!settings.fullscreen_enabled) return;

        writeSchedule(userId, {
          nextDueAt: Date.now() + AD_INTERVAL_MS,
          lastAdId: justPublished.id,
          nextIndex: schedule?.nextIndex || 0,
        });

        setAd(justPublished);
        setCountdown(settings.launch_countdown_seconds || 5);
        setOpen(true);

        await recordLaunchAdShown(userId, justPublished.id);
        trackAdMetric(justPublished.id, "impression", "launch");
      } finally {
        checkingRef.current = false;
      }
      return;
    }

    const isSwipeTriggered = pendingSwipeAdRef.current;
    if (
      !isSwipeTriggered &&
      (!schedule || !Number.isFinite(schedule.nextDueAt) || now < schedule.nextDueAt)
    ) {
      return;
    }

    checkingRef.current = true;
    try {
      const settings = await fetchAdSettingsClient();
      if (!settings.fullscreen_enabled && !isSwipeTriggered) return;

      let ads = await fetchActiveAdsForClient({ format: "fullscreen" });
      if ((!ads || ads.length === 0) && isSwipeTriggered) {
        ads = await fetchActiveAdsForClient({ format: "standard" });
      }
      if (!ads || ads.length === 0) {
        pendingSwipeAdRef.current = false;
        writeSchedule(userId, {
          nextDueAt: Date.now() + AD_INTERVAL_MS,
          lastAdId: schedule?.lastAdId || null,
          nextIndex: schedule?.nextIndex || 0,
        });
        return;
      }

      if (isPathExcluded(pathname, ownUsername) || isUserBusyInFlow()) {
        // Pause until user leaves chat/profile — keep pending trigger / nextDueAt due
        return;
      }

      pendingSwipeAdRef.current = false;
      const { chosen, nextIndex } = pickNextChronologicalAd(ads, schedule);
      if (!chosen) return;

      writeSchedule(userId, {
        nextDueAt: Date.now() + AD_INTERVAL_MS,
        lastAdId: chosen.id,
        nextIndex,
      });

      setAd(chosen);
      setCountdown(settings.launch_countdown_seconds || 20);
      setOpen(true);

      await recordLaunchAdShown(userId, chosen.id);
      trackAdMetric(chosen.id, "impression", "launch");
    } finally {
      checkingRef.current = false;
    }
  }, [sessionChecked, open, pathname, ownUsername, user?.id]);

  // Re-evaluate on navigation, chat/profile exit, or timer maturity every cycle
  useEffect(() => {
    if (!sessionChecked || open) return;

    let cancelled = false;
    const settleTimer = setTimeout(() => {
      if (!cancelled) attemptShowDueAd();
    }, 250);

    const schedule = readSchedule(user?.id || null);
    const waitMs = schedule?.nextDueAt
      ? Math.max(500, Math.min(AD_INTERVAL_MS, schedule.nextDueAt - Date.now() + 250))
      : AD_INTERVAL_MS;

    const dueTimer = setTimeout(() => {
      if (!cancelled) setScheduleTick((t) => t + 1);
    }, waitMs);

    return () => {
      cancelled = true;
      clearTimeout(settleTimer);
      clearTimeout(dueTimer);
    };
  }, [sessionChecked, pathname, ownUsername, user?.id, open, scheduleTick, attemptShowDueAd]);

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

        {/* Advert Creative (Auto-advancing Slideshow / Short Video) */}
        <AdMediaSlideshow
          ad={ad}
          containerClassName="relative flex max-h-[44dvh] min-h-[200px] w-full items-center justify-center overflow-hidden bg-black"
          mediaClassName="max-h-[44dvh] w-full object-contain"
          autoAdvanceMs={3500}
        />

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
