"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { trackAdMetric } from "@/lib/data/adsClient";
import {
  AD_REPORT_REASONS,
  resolveAdChatHref,
  resolveAdContactHref,
  sanitizeDestinationUrl,
} from "@/lib/constants/advertising";
import { ReportListingButton } from "@/components/ui/ReportListingButton";
import { AdMediaSlideshow } from "@/components/ads/AdMediaSlideshow";
import { ArrowRightIcon, MapPinIcon, MessageSquareIcon } from "@/components/ui/Icons";

function resolveAdHref(ad) {
  return sanitizeDestinationUrl(ad?.destination_url) || resolveAdContactHref(ad?.contact_info);
}

export function SponsoredAdCard({ ad, placement = "homepage", preview = false }) {
  const router = useRouter();
  const { isAuthenticated, openAuthPrompt } = useAuthGate();
  const cardRef = useRef(null);
  const trackedRef = useRef(false);

  useEffect(() => {
    if (preview || !ad?.id || trackedRef.current) return;
    const node = cardRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting) && !trackedRef.current) {
          trackedRef.current = true;
          trackAdMetric(ad.id, "impression", placement);
          observer.disconnect();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [ad?.id, placement, preview]);

  if (!ad) return null;

  const href = resolveAdHref(ad);
  const chatHref = !preview ? resolveAdChatHref(ad) : null;
  const isInternal = href && href.startsWith("/");
  const isExternalHttp = href && /^https?:\/\//i.test(href);

  const handleCtaClick = () => {
    if (!preview && ad.id) {
      trackAdMetric(ad.id, "click", placement);
    }
  };

  const handleMessageClick = () => {
    if (!chatHref) return;
    trackAdMetric(ad.id, "click", placement);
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
    <article
      ref={cardRef}
      className="flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-gold-500/25 bg-forest-900/95 shadow-sm transition hover:border-gold-400/45"
    >
      <div>
        <AdMediaSlideshow
          ad={ad}
          containerClassName="relative aspect-[16/9] w-full overflow-hidden border-b border-white/[0.06] bg-forest-950"
          mediaClassName="h-full w-full object-cover"
          autoAdvanceMs={4000}
          emptyFallback={
            <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
              Advert Creative Preview
            </div>
          }
        >
          <span className="absolute left-3 top-3 z-20 inline-flex items-center rounded-md border border-gold-500/40 bg-forest-950/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-gold-300 backdrop-blur-sm">
            Sponsored
          </span>
          {ad.category && (
            <span className="absolute right-3 top-3 z-20 rounded-md border border-white/15 bg-forest-950/85 px-2 py-0.5 text-[10px] font-medium text-slate-200 backdrop-blur-sm">
              {ad.category}
            </span>
          )}
        </AdMediaSlideshow>

        <div className="p-4 sm:p-5">
          <div className="flex items-center gap-2.5">
            {ad.logo_url ? (
              <img
                src={ad.logo_url}
                alt={ad.advertiser_name}
                className="h-8 w-8 shrink-0 rounded-lg border border-white/15 object-cover"
              />
            ) : (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-gold-500/30 bg-gold-500/15 text-xs font-bold text-gold-200">
                {(ad.advertiser_name || "AD").slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-gold-200">
                {ad.advertiser_name}
              </p>
              {Array.isArray(ad.target_locations) && ad.target_locations.length > 0 && (
                <p className="flex items-center gap-1 truncate text-[11px] text-slate-400">
                  <MapPinIcon className="h-3 w-3 shrink-0" />
                  <span className="truncate">{ad.target_locations.join(", ")}</span>
                </p>
              )}
            </div>
          </div>

          <h3 className="mt-3 break-words text-sm font-bold leading-snug text-white sm:text-[15px]">
            {ad.title}
          </h3>
          <p className="mt-1.5 line-clamp-3 break-words text-xs leading-relaxed text-slate-300">
            {ad.description}
          </p>
          {ad.contact_info && (
            <p className="mt-2 truncate text-[11px] text-slate-400">
              Contact: <span className="text-slate-200">{ad.contact_info}</span>
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] px-4 py-3 sm:px-5">
        {chatHref && (
          <button
            type="button"
            onClick={handleMessageClick}
            className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg bg-gold-500 px-3.5 py-2 text-xs font-bold text-forest-950 transition hover:bg-gold-400"
          >
            <MessageSquareIcon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Message</span>
          </button>
        )}

        {href ? (
          isInternal ? (
            <Link
              href={href}
              onClick={handleCtaClick}
              className={
                chatHref
                  ? "btn-secondary shrink-0 px-3 py-2 text-xs font-semibold"
                  : "inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg bg-gold-500 px-3.5 py-2 text-xs font-bold text-forest-950 transition hover:bg-gold-400"
              }
            >
              <span className="truncate">{ad.cta_label || "Learn More"}</span>
              <ArrowRightIcon className="h-3.5 w-3.5 shrink-0" />
            </Link>
          ) : (
            <a
              href={href}
              onClick={handleCtaClick}
              target={isExternalHttp ? "_blank" : undefined}
              rel={isExternalHttp ? "noopener noreferrer nofollow" : undefined}
              className={
                chatHref
                  ? "btn-secondary shrink-0 px-3 py-2 text-xs font-semibold"
                  : "inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg bg-gold-500 px-3.5 py-2 text-xs font-bold text-forest-950 transition hover:bg-gold-400"
              }
            >
              <span className="truncate">{ad.cta_label || "Learn More"}</span>
              <ArrowRightIcon className="h-3.5 w-3.5 shrink-0" />
            </a>
          )
        ) : (
          !chatHref && (
            <span className="inline-flex min-w-0 flex-1 items-center justify-center rounded-lg border border-gold-500/30 bg-gold-500/10 px-3 py-2 text-xs font-semibold text-gold-200">
              <span className="truncate">{ad.contact_info || "Sponsored"}</span>
            </span>
          )
        )}

        {!preview && (
          <ReportListingButton
            targetType="advertisement"
            targetId={ad.id}
            targetTitle={ad.title}
            reportedUserId={ad.advertiser_id || null}
            dialogTitle="Report Advertisement"
            label="Report Ad"
            reasons={AD_REPORT_REASONS}
            iconOnly
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.03] text-slate-400 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
          />
        )}
      </div>
    </article>
  );
}
