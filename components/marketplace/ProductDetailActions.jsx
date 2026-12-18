"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  getSavedItemState,
  hasUserReportedTarget,
  toggleSavedItem,
  submitSafetyReport,
} from "@/lib/data/marketplaceClient";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import { formatNaira, INPUT_CLASS } from "@/lib/utils/format";
import {
  BookmarkIcon,
  FlagIcon,
  MessageSquareIcon,
  ShareIcon,
} from "@/components/ui/Icons";
import { MarketplaceSafetyNotice } from "@/components/marketplace/MarketplaceSafetyNotice";

const REPORT_REASONS = [
  "Fraudulent listing",
  "Misleading information",
  "Prohibited product",
  "Inappropriate images",
  "Suspicious seller",
  "Other",
];

export function ProductDetailActions({ item }) {
  const router = useRouter();
  const { isAuthenticated, user, openAuthPrompt, showToast } = useAuthGate();

  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [alreadyReported, setAlreadyReported] = useState(false);
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState("");
  const [reporting, setReporting] = useState(false);

  const itemHref = `/marketplace/${item.slug}`;

  useEffect(() => {
    let mounted = true;
    if (!user?.id || !item?.slug) {
      setSaved(false);
      setAlreadyReported(false);
      return;
    }
    getSavedItemState(user.id, "product", item.slug).then((isSaved) => {
      if (mounted) setSaved(isSaved);
    });
    hasUserReportedTarget(
      user.id,
      "marketplace",
      item.slug || item.id
    ).then((reported) => {
      if (mounted) setAlreadyReported(reported);
    });
    return () => {
      mounted = false;
    };
  }, [user?.id, item?.slug, item?.id]);

  const isOwnListing = Boolean(
    user?.id && item?.seller_id && user.id === item.seller_id
  );
  const isSold = item?.status === "sold";

  const handleContactSeller = () => {
    if (isOwnListing) {
      router.push(`/dashboard/products?edit=${encodeURIComponent(item.slug)}`);
      return;
    }

    const params = new URLSearchParams();
    if (item.seller_username) params.set("to", item.seller_username);
    if (item.seller_id) params.set("sellerId", item.seller_id);
    if (item.seller_name) params.set("name", item.seller_name);
    if (item.title) params.set("itemTitle", item.title);
    if (item.price_ngn !== undefined && item.price_ngn !== null) {
      params.set("itemPrice", formatNaira(item.price_ngn));
    }
    params.set("itemUrl", itemHref);
    params.set("from", itemHref);

    const dest = `/dashboard/messages?${params.toString()}`;

    if (!isAuthenticated) {
      openAuthPrompt({
        title: `Contact ${item.seller_name}`,
        message:
          "Join MOUAU Connect to message sellers directly, ask questions, and arrange safe campus meetups.",
        nextUrl: sanitizeNextUrl(dest, itemHref),
      });
      return;
    }
    router.push(dest);
  };

  const handleShare = async () => {
    if (typeof window === "undefined") return;
    const shareUrl = `${window.location.origin}${itemHref}`;
    const shareText = `${item.title} (${formatNaira(item.price_ngn)}) on MOUAU Connect`;
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({
          title: item.title,
          text: shareText,
          url: shareUrl,
        });
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        showToast("Listing link copied to clipboard!");
        return;
      }
    } catch (err) {
      if (err?.name === "AbortError") return;
    }
    showToast("Copy link from your address bar to share this listing.");
  };

  const handleSaveToggle = async () => {
    if (!isAuthenticated) {
      openAuthPrompt({
        title: "Save Product",
        message:
          "Join MOUAU Connect to save products to your wishlist and come back to them anytime.",
        nextUrl: sanitizeNextUrl(itemHref, "/marketplace"),
      });
      return;
    }

    setSaving(true);
    const { saved: nextSaved, error } = await toggleSavedItem({
      userId: user.id,
      itemType: "product",
      itemSlug: item.slug,
      itemTitle: item.title,
      itemPriceText: formatNaira(item.price_ngn),
      itemHref,
    });
    setSaving(false);

    if (error) {
      showToast(error);
      return;
    }
    setSaved(nextSaved);
    showToast(
      nextSaved ? "Saved to your wishlist." : "Removed from saved items."
    );
  };

  const handleReportClick = () => {
    if (!isAuthenticated) {
      openAuthPrompt({
        title: "Report This Listing",
        message:
          "Please log in or create a free account to submit a safety report to our moderation team.",
        nextUrl: sanitizeNextUrl(itemHref, "/marketplace"),
      });
      return;
    }
    if (alreadyReported) {
      showToast("You have already reported this listing. Our moderation team is reviewing it.");
      return;
    }
    setReportOpen((v) => !v);
  };

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    if (!user?.id) return;
    setReporting(true);
    const { duplicate, error } = await submitSafetyReport({
      userId: user.id,
      sellerId: item.seller_id || null,
      targetType: "marketplace",
      targetId: item.slug || item.id,
      reason,
      details,
    });
    setReporting(false);

    if (error) {
      if (duplicate) {
        setAlreadyReported(true);
        setReportOpen(false);
      }
      showToast(error);
      return;
    }
    setAlreadyReported(true);
    setReportOpen(false);
    setDetails("");
    showToast("Thank you. Safety report submitted for moderation review.");
  };

  return (
    <div className="mt-5 space-y-2.5">
      <button
        type="button"
        disabled={isSold && !isOwnListing}
        onClick={handleContactSeller}
        className="btn-primary w-full py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-55"
      >
        <MessageSquareIcon className="h-4 w-4" />
        <span>
          {isOwnListing
            ? "Manage Your Listing"
            : isSold
            ? "Item Marked as Sold"
            : "Contact Seller"}
        </span>
      </button>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleSaveToggle}
          disabled={saving}
          className="btn-secondary w-full"
        >
          <BookmarkIcon
            className={`h-3.5 w-3.5 ${
              saved ? "fill-brand-400 text-brand-400" : ""
            }`}
          />
          <span>{saved ? "Saved" : "Save Listing"}</span>
        </button>

        <button
          type="button"
          onClick={handleShare}
          className="btn-secondary w-full"
        >
          <ShareIcon className="h-3.5 w-3.5" />
          <span>Share</span>
        </button>
      </div>

      {!isOwnListing && !isSold && (
        <MarketplaceSafetyNotice variant="contact" className="mt-1" />
      )}

      {!isOwnListing && (
        <button
          type="button"
          onClick={handleReportClick}
          disabled={alreadyReported}
          className="btn-danger w-full disabled:cursor-not-allowed disabled:opacity-60"
        >
          <FlagIcon className="h-3.5 w-3.5" />
          <span>{alreadyReported ? "Listing Reported" : "Report Listing"}</span>
        </button>
      )}

      {reportOpen && (
        <form
          onSubmit={handleSubmitReport}
          className="space-y-2.5 rounded-xl border border-rose-500/25 bg-forest-950/90 p-3.5"
        >
          <p className="text-xs font-semibold text-rose-300">
            Submit Safety Report
          </p>
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className={`${INPUT_CLASS} py-2 text-xs`}
          >
            {REPORT_REASONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <textarea
            rows={2}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Optional details for moderators…"
            className={`${INPUT_CLASS} py-2 text-xs`}
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReportOpen(false)}
              className="btn-ghost py-1.5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={reporting}
              className="btn-danger py-1.5"
            >
              {reporting ? "Submitting…" : "Submit Report"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
