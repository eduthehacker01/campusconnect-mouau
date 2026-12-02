"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { fetchSavedItems, toggleSavedItem } from "@/lib/data/marketplaceClient";
import { Badge } from "@/components/ui/Badge";
import { BookmarkIcon } from "@/components/ui/Icons";

export default function DashboardSavedPage() {
  const { user, showToast } = useAuthGate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    if (!user?.id) return;
    fetchSavedItems(user.id).then((rows) => {
      if (!mounted) return;
      setItems(rows);
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const handleRemove = async (item) => {
    if (!user?.id) return;
    const { saved, error } = await toggleSavedItem({
      userId: user.id,
      itemType: item.item_type,
      itemSlug: item.item_slug,
      itemTitle: item.item_title,
      itemPriceText: item.item_price_text || "",
      itemHref: item.item_href,
    });
    if (error) {
      showToast(error);
      return;
    }
    if (!saved) {
      setItems((prev) => prev.filter((i) => i.id !== item.id));
      showToast("Removed from saved items.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
            Wishlist & Bookmarks
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
            My Saved Items
          </h1>
        </div>
        <Link href="/marketplace" className="btn-secondary">
          Browse Marketplace
        </Link>
      </div>

      {loading ? (
        <div className="surface-panel p-6 text-xs text-slate-400">
          Loading saved items…
        </div>
      ) : items.length === 0 ? (
        <div className="surface-panel p-8 text-center">
          <BookmarkIcon className="mx-auto h-6 w-6 text-slate-500" />
          <p className="mt-2 text-sm font-semibold text-white">
            No saved items yet
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Click &ldquo;Save Product&rdquo; on any marketplace listing to
            bookmark it here.
          </p>
          <Link href="/marketplace" className="btn-primary mt-4 inline-flex">
            Explore Marketplace
          </Link>
        </div>
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-2">
          {items.map((item) => (
            <div
              key={item.id}
              className="surface-panel flex items-center justify-between gap-3 p-4"
            >
              <div className="min-w-0">
                <Badge variant="subtle">{item.item_type}</Badge>
                <Link
                  href={item.item_href}
                  className="mt-2 block truncate text-sm font-semibold text-white transition hover:text-brand-300"
                >
                  {item.item_title}
                </Link>
                {item.item_price_text && (
                  <p className="mt-0.5 text-xs font-semibold tabular-nums text-brand-400">
                    {item.item_price_text}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Link href={item.item_href} className="btn-secondary px-3 py-1.5">
                  Open
                </Link>
                <button
                  type="button"
                  onClick={() => handleRemove(item)}
                  className="text-[11px] font-medium text-slate-500 transition hover:text-rose-400"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
