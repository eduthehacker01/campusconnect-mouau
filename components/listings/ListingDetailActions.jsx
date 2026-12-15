"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  getSavedItemState,
  toggleSavedItem,
} from "@/lib/data/marketplaceClient";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import { ReportListingButton } from "@/components/ui/ReportListingButton";
import { BookmarkIcon, MessageSquareIcon } from "@/components/ui/Icons";

/**
 * Reusable interactive action bar for public listing detail pages
 * (Services, Accommodation, Lost & Found, Food & Businesses, Opportunities).
 */
export function ListingDetailActions({
  itemType,
  itemSlug,
  itemTitle,
  itemPriceText = "",
  itemHref,
  showContact = true,
  contactLabel = "Contact",
  contactPromptTitle = "Send a Message",
  contactPromptMessage = "Join MOUAU Connect to message members directly and connect safely.",
  recipientId = "",
  recipientUsername = "",
  recipientName = "",
  saveLabel = "Save Item",
  savedLabel = "Saved",
  savePromptTitle = "Save Listing",
  savePromptMessage = "Join MOUAU Connect to bookmark listings and access them anytime in Saved Items.",
  reportTargetType = "",
  reportTargetId = "",
  layout = "stack", // "stack" | "inline"
}) {
  const router = useRouter();
  const { isAuthenticated, user, openAuthPrompt, showToast } = useAuthGate();

  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let mounted = true;
    if (!user?.id || !itemSlug || !itemType) {
      setSaved(false);
      return;
    }
    getSavedItemState(user.id, itemType, itemSlug).then((isSaved) => {
      if (mounted) setSaved(isSaved);
    });
    return () => {
      mounted = false;
    };
  }, [user?.id, itemType, itemSlug]);

  const buildContactUrl = () => {
    const params = new URLSearchParams();
    const cleanTo = String(recipientUsername || "").trim();
    const cleanId = String(recipientId || "").trim();
    const cleanName = String(recipientName || "").trim();
    const cleanTitle = String(itemTitle || "").trim();
    const cleanUrl = String(itemHref || "").trim();

    if (cleanTo) params.set("to", cleanTo);
    if (cleanId) params.set("sellerId", cleanId);
    if (cleanName) params.set("name", cleanName);
    if (cleanTitle) params.set("itemTitle", cleanTitle);
    if (cleanUrl) params.set("itemUrl", cleanUrl);

    const qs = params.toString();
    return qs ? `/dashboard/messages?${qs}` : "/dashboard/messages";
  };

  const handleContact = () => {
    const dest = buildContactUrl();
    if (!isAuthenticated) {
      openAuthPrompt({
        title: contactPromptTitle,
        message: contactPromptMessage,
        nextUrl: sanitizeNextUrl(dest, itemHref || "/dashboard/messages"),
      });
      return;
    }
    router.push(dest);
  };

  const handleSaveToggle = async () => {
    if (!isAuthenticated) {
      openAuthPrompt({
        title: savePromptTitle,
        message: savePromptMessage,
        nextUrl: sanitizeNextUrl(itemHref || "/", "/"),
      });
      return;
    }

    setSaving(true);
    const { saved: nextSaved, error } = await toggleSavedItem({
      userId: user.id,
      itemType,
      itemSlug,
      itemTitle,
      itemPriceText,
      itemHref,
    });
    setSaving(false);

    if (error) {
      showToast(error);
      return;
    }

    setSaved(nextSaved);
    showToast(
      nextSaved ? "Saved to your Saved Items." : "Removed from Saved Items."
    );
  };

  const isInline = layout === "inline";
  const containerClass = isInline
    ? "flex flex-wrap items-center gap-2.5"
    : "mt-5 space-y-2.5";

  const saveButtonClass = saved
    ? `${
        isInline ? "px-5 py-3 text-xs" : "w-full py-2.5 text-sm"
      } inline-flex items-center justify-center gap-2 rounded-xl border border-brand-500/50 bg-brand-600/15 font-semibold text-brand-300 transition hover:bg-brand-600/25 disabled:opacity-60`
    : `${
        isInline ? "px-5 py-3 text-xs" : "w-full py-2.5 text-sm"
      } inline-flex items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-forest-950/80 font-semibold text-slate-200 transition hover:border-white/25 hover:text-white disabled:opacity-60`;

  return (
    <div className={containerClass}>
      {showContact && (
        <button
          type="button"
          onClick={handleContact}
          className={
            isInline
              ? "btn-primary px-6 py-3 text-sm"
              : "btn-primary w-full py-2.5 text-sm"
          }
        >
          <MessageSquareIcon className="h-4 w-4" />
          <span>{contactLabel}</span>
        </button>
      )}

      <button
        type="button"
        onClick={handleSaveToggle}
        disabled={saving}
        className={saveButtonClass}
      >
        <BookmarkIcon className="h-4 w-4" />
        <span>{saving ? "Updating…" : saved ? savedLabel : saveLabel}</span>
      </button>

      {reportTargetType && (
        <ReportListingButton
          targetType={reportTargetType}
          targetId={reportTargetId || itemSlug}
          targetTitle={itemTitle}
          className={isInline ? "btn-danger px-4 py-3 text-xs" : "btn-danger w-full"}
        />
      )}
    </div>
  );
}
