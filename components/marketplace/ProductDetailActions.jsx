"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  getSavedItemState,
  toggleSavedItem,
  submitSafetyReport,
} from "@/lib/data/marketplaceClient";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import { formatNaira, INPUT_CLASS } from "@/lib/utils/format";
import { ReportListingButton } from "@/components/ui/ReportListingButton";
import {
  BookmarkIcon,
  FlagIcon,
  MessageSquareIcon,
} from "@/components/ui/Icons";

const REPORT_REASONS = [
  "Suspected scam or fraud",
  "Misleading price or description",
  "Prohibited or unsafe item",
  "Spam or duplicate listing",
];

export function ProductDetailActions({ item }) {
  const router = useRouter();
  const { isAuthenticated, user, openAuthPrompt, showToast } = useAuthGate();

  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState("");
  const [reporting, setReporting] = useState(false);

  const itemHref = `/marketplace/${item.slug}`;

  useEffect(() => {
    let mounted = true;
    if (!user?.id || !item?.slug) {
      setSaved(false);
      return;
    }
    getSavedItemState(user.id, "product", item.slug).then((isSaved) => {
      if (mounted) setSaved(isSaved);
    });
    return () => {
      mounted = false;
    };
  }, [user?.id, item?.slug]);

  const handleContactSeller = () => {
    const targetUsername = item.seller_username || "";
    const dest = targetUsername
      ? `/dashboard/messages?to=${encodeURIComponent(
          targetUsername
        )}&name=${encodeURIComponent(item.seller_name || "")}`
      : "/dashboard/messages";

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
    setReportOpen((v) => !v);
  };

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    if (!user?.id) return;
    setReporting(true);
    const { error } = await submitSafetyReport({
      userId: user.id,
      targetType: "marketplace_listing",
      targetId: item.slug || item.id,
      reason,
      details,
    });
    setReporting(false);

    if (error) {
      showToast(error);
      return;
    }
    setReportOpen(false);
    setDetails("");
    showToast("Thank you. Safety report submitted for review.");
  };

  return (
    <div className="mt-5 space-y-2.5">
      <button
        type="button"
        onClick={handleContactSeller}
        className="btn-primary w-full py-2.5 text-sm"
      >
        <MessageSquareIcon className="h-4 w-4" />
        <span>Contact Seller</span>
      </button>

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
        <span>{saved ? "Saved in Wishlist" : "Save Product"}</span>
      </button>

      {isAuthenticated ? (
        <button
          type="button"
          onClick={handleReportClick}
          className="btn-danger w-full"
        >
          <FlagIcon className="h-3.5 w-3.5" />
          <span>Report Listing</span>
        </button>
      ) : (
        <ReportListingButton
          targetType="marketplace"
          targetId={item.slug || item.id}
          targetTitle={item.title}
          label="Report Listing"
        />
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
