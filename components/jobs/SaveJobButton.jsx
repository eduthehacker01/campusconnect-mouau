"use client";

import { useEffect, useState } from "react";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { getSavedItemState, toggleSavedItem } from "@/lib/data/marketplaceClient";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import { BookmarkIcon } from "@/components/ui/Icons";

export function SaveJobButton({ item, variant = "icon" }) {
  const { isAuthenticated, user, openAuthPrompt, showToast } = useAuthGate();
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const itemHref = `/jobs/${item.slug}`;

  useEffect(() => {
    let mounted = true;
    if (!user?.id || !item?.slug) {
      setSaved(false);
      return;
    }
    getSavedItemState(user.id, "job", item.slug).then((isSaved) => {
      if (mounted) setSaved(isSaved);
    });
    return () => {
      mounted = false;
    };
  }, [user?.id, item?.slug]);

  const handleToggle = async (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    if (!isAuthenticated || !user?.id) {
      openAuthPrompt({
        title: "Save this job",
        message:
          "Join MOUAU Connect to bookmark job openings and access them anytime in Saved Items.",
        nextUrl: sanitizeNextUrl(itemHref, "/jobs"),
      });
      return;
    }

    setSaving(true);
    const { saved: nextSaved, error } = await toggleSavedItem({
      userId: user.id,
      itemType: "job",
      itemSlug: item.slug,
      itemTitle: item.title,
      itemPriceText: item.salary_text || item.job_type || "",
      itemHref,
    });
    setSaving(false);

    if (error) {
      showToast(error);
      return;
    }
    setSaved(nextSaved);
    showToast(nextSaved ? "Job saved to Saved Items." : "Removed from Saved Jobs.");
  };

  if (variant === "button") {
    return (
      <button
        type="button"
        onClick={handleToggle}
        disabled={saving}
        aria-pressed={saved}
        className={
          saved
            ? "inline-flex w-full items-center justify-center gap-2 rounded-xl border border-brand-500/50 bg-brand-600/15 py-2.5 text-sm font-semibold text-brand-300 transition hover:bg-brand-600/25 disabled:opacity-60"
            : "inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-forest-950/80 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-white/25 hover:text-white disabled:opacity-60"
        }
      >
        <BookmarkIcon
          className={`h-4 w-4 ${saved ? "fill-brand-400 text-brand-400" : ""}`}
        />
        <span>{saving ? "Updating…" : saved ? "Saved Job" : "Save Job"}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={saving}
      className={`btn-secondary px-3 ${
        saved ? "border-brand-500/50 bg-brand-600/15 text-brand-300" : ""
      }`}
      title={saved ? "Saved Job" : "Save Job"}
      aria-pressed={saved}
    >
      <BookmarkIcon
        className={`h-3.5 w-3.5 ${saved ? "fill-brand-400 text-brand-400" : ""}`}
      />
      <span className="sr-only">{saved ? "Saved Job" : "Save Job"}</span>
    </button>
  );
}
