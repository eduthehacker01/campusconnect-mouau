"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { fetchSavedItems, toggleSavedItem } from "@/lib/data/marketplaceClient";
import { Badge } from "@/components/ui/Badge";
import { BookmarkIcon } from "@/components/ui/Icons";

const SAVED_FILTERS = [
  { key: "all", label: "All", browseHref: "/marketplace", browseLabel: "Browse Marketplace" },
  { key: "product", label: "Products", browseHref: "/marketplace", browseLabel: "Explore Marketplace" },
  { key: "opportunity", label: "Opportunities", browseHref: "/opportunities", browseLabel: "Explore Opportunities" },
  { key: "accommodation", label: "Accommodation", browseHref: "/accommodation", browseLabel: "Explore Accommodation" },
  { key: "service", label: "Services", browseHref: "/services", browseLabel: "Explore Services" },
  { key: "business", label: "Businesses", browseHref: "/food-and-businesses", browseLabel: "Explore Food & Businesses" },
];

const TYPE_LABELS = {
  product: "Product",
  opportunity: "Opportunity",
  accommodation: "Accommodation",
  service: "Service",
  business: "Business",
  "lost-and-found": "Lost & Found",
};

function normalizeSavedType(rawType) {
  return String(rawType || "product").trim().toLowerCase();
}

export default function DashboardSavedPage() {
  const { user, showToast } = useAuthGate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState("all");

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

  const counts = useMemo(() => {
    const map = { all: items.length };
    for (const item of items) {
      const key = normalizeSavedType(item.item_type);
      map[key] = (map[key] || 0) + 1;
    }
    return map;
  }, [items]);

  const filteredItems = useMemo(() => {
    if (activeFilter === "all") return items;
    return items.filter(
      (item) => normalizeSavedType(item.item_type) === activeFilter
    );
  }, [items, activeFilter]);

  const activeFilterMeta =
    SAVED_FILTERS.find((f) => f.key === activeFilter) || SAVED_FILTERS[0];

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
            Wishlist &amp; Bookmarks
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
            My Saved Items
          </h1>
        </div>
        <Link href={activeFilterMeta.browseHref} className="btn-secondary">
          {activeFilterMeta.browseLabel}
        </Link>
      </div>

      {/* Category Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter saved items by category"
        className="no-scrollbar flex gap-2 overflow-x-auto pb-1"
      >
        {SAVED_FILTERS.map((tab) => {
          const isActive = activeFilter === tab.key;
          const count = counts[tab.key] || 0;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveFilter(tab.key)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                isActive
                  ? "bg-brand-600 text-white"
                  : "border border-white/[0.08] bg-forest-900/80 text-slate-300 hover:text-white"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                  isActive
                    ? "bg-white/20 text-white"
                    : "bg-white/[0.06] text-slate-400"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="surface-panel p-6 text-xs text-slate-400">
          Loading saved items…
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="surface-panel p-8 text-center">
          <BookmarkIcon className="mx-auto h-6 w-6 text-slate-500" />
          <p className="mt-2 text-sm font-semibold text-white">
            {activeFilter === "all"
              ? "No saved items yet"
              : `No saved ${activeFilterMeta.label.toLowerCase()} yet`}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {activeFilter === "all"
              ? "Bookmark products, opportunities, accommodation, services, or businesses across MOUAU Connect to find them quickly here."
              : `Click the Save button on any listing in ${activeFilterMeta.label} to bookmark it here.`}
          </p>
          <Link
            href={activeFilterMeta.browseHref}
            className="btn-primary mt-4 inline-flex"
          >
            {activeFilterMeta.browseLabel}
          </Link>
        </div>
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-2">
          {filteredItems.map((item) => {
            const typeKey = normalizeSavedType(item.item_type);
            const typeLabel = TYPE_LABELS[typeKey] || item.item_type;
            return (
              <div
                key={item.id}
                className="surface-panel flex items-center justify-between gap-3 p-4"
              >
                <div className="min-w-0">
                  <Badge variant="subtle">{typeLabel}</Badge>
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
            );
          })}
        </div>
      )}
    </div>
  );
}
