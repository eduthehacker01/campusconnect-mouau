"use client";

import { useEffect, useState } from "react";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { getSavedItemState, toggleSavedItem } from "@/lib/data/marketplaceClient";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import { formatNaira } from "@/lib/utils/format";
import { BookmarkIcon } from "@/components/ui/Icons";

export function SaveProductButton({ item, variant = "button" }) {
  const { isAuthenticated, user, openAuthPrompt, showToast } = useAuthGate();
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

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

  const handleToggle = async (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    if (!isAuthenticated || !user?.id) {
      openAuthPrompt({
        title: "Save this product",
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
    showToast(nextSaved ? "Saved to your wishlist." : "Removed from saved items.");
  };

  const isOverlay = variant === "overlay";

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={saving}
      className={
        isOverlay
          ? `flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-md transition ${
              saved
                ? "border-brand-400/60 bg-brand-600/90 text-white"
                : "border-white/15 bg-black/60 text-white hover:bg-black/80"
            }`
          : "btn-secondary px-3"
      }
      title={saved ? "Saved in Wishlist" : "Save product"}
      aria-pressed={saved}
    >
      <BookmarkIcon
        className={`h-3.5 w-3.5 ${
          saved
            ? isOverlay
              ? "fill-white text-white"
              : "fill-brand-400 text-brand-400"
            : ""
        }`}
      />
      <span className="sr-only">
        {saved ? "Saved in Wishlist" : "Save product"}
      </span>
    </button>
  );
}
