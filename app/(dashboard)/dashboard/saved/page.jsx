"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { MarketplaceBackButton } from "@/components/marketplace/MarketplaceBackButton";
import {
  fetchProductsBySlugs,
  fetchSavedItems,
  toggleSavedItem,
} from "@/lib/data/marketplaceClient";
import { extractProductMedia } from "@/lib/constants/marketplace";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import { formatNaira, formatNairaText } from "@/lib/utils/format";
import { Badge } from "@/components/ui/Badge";
import { BookmarkIcon, ShoppingBagIcon } from "@/components/ui/Icons";

const SAVED_FILTERS = [
  { key: "all", label: "All", browseHref: "/marketplace", browseLabel: "Browse Marketplace" },
  { key: "job", label: "Jobs", browseHref: "/jobs", browseLabel: "Explore Jobs" },
  { key: "product", label: "Products", browseHref: "/marketplace", browseLabel: "Explore Marketplace" },
  { key: "opportunity", label: "Opportunities", browseHref: "/opportunities", browseLabel: "Explore Opportunities" },
  { key: "accommodation", label: "Accommodation", browseHref: "/accommodation", browseLabel: "Explore Accommodation" },
  { key: "service", label: "Services", browseHref: "/services", browseLabel: "Explore Services" },
  { key: "business", label: "Businesses", browseHref: "/food-and-businesses", browseLabel: "Explore Food & Businesses" },
];

const TYPE_LABELS = {
  job: "Job",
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

function DashboardSavedContent() {
  const searchParams = useSearchParams();
  const { user, showToast } = useAuthGate();

  const rawFrom = (searchParams.get("from") || "").trim();
  const fromParam =
    rawFrom === "marketplace"
      ? "/marketplace"
      : sanitizeNextUrl(rawFrom, "");
  const initialFilter =
    searchParams.get("type") === "product" ? "product" : "all";

  const [items, setItems] = useState([]);
  const [productMap, setProductMap] = useState({});
  const [productsLoaded, setProductsLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState(initialFilter);

  useEffect(() => {
    let mounted = true;
    if (!user?.id) {
      setLoading(false);
      return;
    }
    fetchSavedItems(user.id).then(async (rows) => {
      if (!mounted) return;
      setItems(rows);
      const productSlugs = rows
        .filter((r) => normalizeSavedType(r.item_type) === "product")
        .map((r) => r.item_slug)
        .filter(Boolean);
      if (productSlugs.length > 0) {
        const products = await fetchProductsBySlugs(productSlugs);
        if (mounted) {
          const map = {};
          for (const p of products) {
            if (p?.slug) map[p.slug] = p;
          }
          setProductMap(map);
        }
      }
      if (mounted) {
        setProductsLoaded(true);
        setLoading(false);
      }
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
        <div className="flex min-w-0 items-center gap-3">
          <MarketplaceBackButton
            mode={fromParam && fromParam !== "/marketplace" ? "custom" : "to-marketplace"}
            explicitHref={fromParam && fromParam !== "/marketplace" ? fromParam : ""}
            fallbackHref="/marketplace"
            ariaLabel="Back to Marketplace"
          />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              Buying &amp; Wishlist
            </p>
            <h1 className="truncate text-xl font-bold tracking-tight text-white sm:text-2xl">
              My Saved Items
            </h1>
          </div>
        </div>
        <Link href={activeFilterMeta.browseHref} className="btn-secondary min-h-[38px]">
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
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {filteredItems.map((item) => {
            const typeKey = normalizeSavedType(item.item_type);
            const typeLabel = TYPE_LABELS[typeKey] || item.item_type;
            const liveProduct =
              typeKey === "product" ? productMap[item.item_slug] : null;
            const { coverImage } = liveProduct
              ? extractProductMedia(liveProduct)
              : { coverImage: null };
            const isSold = liveProduct?.status === "sold";
            const displayTitle = liveProduct?.title || item.item_title;
            const displayPrice =
              liveProduct?.price_ngn !== undefined && liveProduct?.price_ngn !== null
                ? formatNaira(liveProduct.price_ngn)
                : item.item_price_text
                ? formatNairaText(item.item_price_text, item.item_price_text)
                : "";

            return (
              <div
                key={item.id}
                className="surface-panel flex min-w-0 w-full flex-col gap-3 overflow-hidden p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
                  {typeKey === "product" && (
                    <Link
                      href={item.item_href}
                      className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-forest-950"
                    >
                      {coverImage ? (
                        <img
                          src={coverImage}
                          alt={displayTitle}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <ShoppingBagIcon className="h-5 w-5 text-brand-400" />
                      )}
                    </Link>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="subtle">{typeLabel}</Badge>
                      {isSold && <Badge variant="gold">Sold</Badge>}
                      {typeKey === "product" && productsLoaded && !liveProduct && (
                        <Badge variant="subtle">Unavailable</Badge>
                      )}
                    </div>
                    <Link
                      href={item.item_href}
                      className="mt-1.5 block truncate text-sm font-semibold text-white transition hover:text-brand-300"
                    >
                      {displayTitle}
                    </Link>
                    {displayPrice && (
                      <p className="mt-0.5 text-xs font-semibold tabular-nums text-brand-400">
                        {displayPrice}
                      </p>
                    )}
                    {liveProduct && (
                      <p className="mt-0.5 truncate text-[11px] text-slate-400">
                        {liveProduct.condition} · {liveProduct.campus_location}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center justify-end gap-3 border-t border-white/[0.06] pt-2.5 sm:border-t-0 sm:pt-0">
                  <Link href={item.item_href} className="btn-secondary px-3.5 py-1.5 text-xs">
                    Open
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleRemove(item)}
                    className="min-h-[32px] px-1 text-xs font-medium text-slate-400 transition hover:text-rose-400"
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

export default function DashboardSavedPage() {
  return (
    <Suspense
      fallback={
        <div className="surface-panel p-6 text-xs text-slate-400">
          Loading saved items…
        </div>
      }
    >
      <DashboardSavedContent />
    </Suspense>
  );
}

