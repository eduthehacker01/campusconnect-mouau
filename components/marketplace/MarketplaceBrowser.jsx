"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import { LOCATIONS } from "@/lib/constants/locations";
import { INPUT_CLASS } from "@/lib/utils/format";
import { EmptyState } from "@/components/ui/EmptyState";
import { PublishProductTrigger } from "@/components/marketplace/PublishProductTrigger";
import { MarketplaceGridCard } from "@/components/marketplace/MarketplaceGridCard";
import {
  MarketplaceBackButton,
  rememberMarketplaceUrl,
} from "@/components/marketplace/MarketplaceBackButton";
import {
  AlertIcon,
  BookmarkIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  CloseIcon,
  GraduationCapIcon,
  MessageSquareIcon,
  SearchIcon,
  ShoppingBagIcon,
  StarIcon,
  UtensilsIcon,
  WrenchIcon,
} from "@/components/ui/Icons";

function CategorySvg({ category, className = "h-4 w-4" }) {
  switch (category) {
    case "Automobile":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
          <path d="M5 17h14v-5l-2-5H7L5 12v5Z" />
          <path d="M3 17v2h2v-2m14 0v2h2v-2" />
          <circle cx="7.5" cy="14" r="1" />
          <circle cx="16.5" cy="14" r="1" />
          <path d="M6.5 11.5h11" />
        </svg>
      );
    case "Gadgets":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
          <rect x="6.5" y="2.5" width="11" height="19" rx="2" />
          <path d="M11 18.5h2" />
          <path d="M10 6.5h4" />
        </svg>
      );
    case "Electronics":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
          <rect x="3" y="4.5" width="18" height="12" rx="2" />
          <path d="M8.5 20.5h7M12 16.5v4" />
        </svg>
      );
    case "Home Furniture":
    case "Home Furnitures":
    case "Furniture":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
          <path d="M4 11V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4" />
          <path d="M2.5 11.5A1.5 1.5 0 0 1 4 10h16a1.5 1.5 0 0 1 1.5 1.5V16a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-4.5Z" />
          <path d="M5 18v2M19 18v2" />
        </svg>
      );
    case "Home Appliances":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
          <rect x="5" y="3" width="14" height="18" rx="2" />
          <path d="M5 9h14M8.5 6h2M15.5 6h.01" />
          <circle cx="12" cy="14.5" r="2.8" />
        </svg>
      );
    case "Books":
      return <GraduationCapIcon className={className} />;
    case "Fashion":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
          <path d="m8 4 4 2 4-2 4 4-2.5 2.5L16 9.5V20H8V9.5l-1.5 1L4 8l4-4Z" />
        </svg>
      );
    case "Food":
      return <UtensilsIcon className={className} />;
    case "Beauty":
      return <StarIcon className={className} />;
    case "Others":
    case "Other":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
          <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
          <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
        </svg>
      );
    default:
      return <ShoppingBagIcon className={className} />;
  }
}

const PRICE_PRESETS = [
  { label: "Under ₦10k", min: "", max: "10000" },
  { label: "₦10k – ₦50k", min: "10000", max: "50000" },
  { label: "₦50k – ₦200k", min: "50000", max: "200000" },
  { label: "₦200k+", min: "200000", max: "" },
];

function FilterSlidersIcon({ className = "h-4 w-4" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M4 6h16M7 12h10M10 18h4" />
    </svg>
  );
}

const STAR_OPTIONS = [
  { value: "", label: "Any Seller Rating" },
  { value: "1", label: "1★" },
  { value: "2", label: "2★" },
  { value: "3", label: "3★" },
  { value: "4", label: "4★" },
  { value: "5", label: "5★" },
];

export function MarketplaceBrowser({
  products = [],
  loadError = null,
  referenceNowMs = 0,
  categories = [],
  conditions = [],
  sortOptions = [],
  initialQ = "",
  initialLocation = "All Locations",
  initialCategory = "All",
  initialCondition = "All",
  initialMinPrice = "",
  initialMaxPrice = "",
  initialMinStars = "",
  initialVerifiedOnly = false,
  initialSort = "newest",
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, openAuthPrompt } = useAuthGate();
  const [isPending, startTransition] = useTransition();

  const [q, setQ] = useState(initialQ);
  const [location, setLocation] = useState(initialLocation);
  const [condition, setCondition] = useState(initialCondition);
  const [minPrice, setMinPrice] = useState(initialMinPrice);
  const [maxPrice, setMaxPrice] = useState(initialMaxPrice);
  const [minStars, setMinStars] = useState(initialMinStars);
  const [verifiedOnly, setVerifiedOnly] = useState(initialVerifiedOnly);
  const [sort, setSort] = useState(initialSort);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const invalidPriceRange =
    minPrice !== "" &&
    maxPrice !== "" &&
    !Number.isNaN(Number(minPrice)) &&
    !Number.isNaN(Number(maxPrice)) &&
    Number(minPrice) > Number(maxPrice);

  useEffect(() => {
    setQ(initialQ);
    setLocation(initialLocation);
    setCondition(initialCondition);
    setMinPrice(initialMinPrice);
    setMaxPrice(initialMaxPrice);
    setMinStars(initialMinStars);
    setVerifiedOnly(initialVerifiedOnly);
    setSort(initialSort);
  }, [
    initialQ,
    initialLocation,
    initialCategory,
    initialCondition,
    initialMinPrice,
    initialMaxPrice,
    initialMinStars,
    initialVerifiedOnly,
    initialSort,
  ]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    rememberMarketplaceUrl(`${window.location.pathname}${window.location.search || ""}`);
  }, [
    initialQ,
    initialLocation,
    initialCategory,
    initialCondition,
    initialMinPrice,
    initialMaxPrice,
    initialMinStars,
    initialVerifiedOnly,
    initialSort,
  ]);

  useEffect(() => {
    if (!mobileFiltersOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setMobileFiltersOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileFiltersOpen]);

  const handleProtectedNav = (href, promptTitle, promptMessage) => {
    const safeHref = sanitizeNextUrl(href, "/marketplace");
    if (!isAuthenticated) {
      openAuthPrompt({
        title: promptTitle,
        message: promptMessage,
        nextUrl: safeHref,
      });
      return;
    }
    router.push(safeHref);
  };

  const buildUrl = (overrides = {}) => {
    const next = {
      q,
      location,
      category: initialCategory,
      condition,
      minPrice,
      maxPrice,
      minStars,
      verifiedOnly,
      sort,
      ...overrides,
    };

    const params = new URLSearchParams();
    if (next.q?.trim()) params.set("q", next.q.trim());
    if (next.location && next.location !== "All Locations") {
      params.set("location", next.location);
    }
    if (next.category && next.category !== "All") {
      params.set("category", next.category);
    }
    if (next.condition && next.condition !== "All") {
      params.set("condition", next.condition);
    }
    if (next.minPrice !== "" && next.minPrice !== null && next.minPrice !== undefined) {
      params.set("minPrice", String(next.minPrice));
    }
    if (next.maxPrice !== "" && next.maxPrice !== null && next.maxPrice !== undefined) {
      params.set("maxPrice", String(next.maxPrice));
    }
    if (next.minStars) {
      params.set("minStars", String(next.minStars));
    }
    if (next.verifiedOnly) {
      params.set("verified", "1");
    }
    if (next.sort && next.sort !== "newest") {
      params.set("sort", next.sort);
    }

    const qs = params.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  };

  const applyFilters = (overrides = {}, { closeMobile = false } = {}) => {
    const nextMin =
      overrides.minPrice !== undefined ? overrides.minPrice : minPrice;
    const nextMax =
      overrides.maxPrice !== undefined ? overrides.maxPrice : maxPrice;
    if (
      nextMin !== "" &&
      nextMax !== "" &&
      !Number.isNaN(Number(nextMin)) &&
      !Number.isNaN(Number(nextMax)) &&
      Number(nextMin) > Number(nextMax)
    ) {
      return;
    }
    const targetUrl = buildUrl(overrides);
    rememberMarketplaceUrl(targetUrl);
    if (closeMobile) setMobileFiltersOpen(false);
    startTransition(() => {
      router.push(targetUrl, { scroll: false });
    });
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    applyFilters({ q }, { closeMobile: true });
  };

  const resetAll = () => {
    setQ("");
    setLocation("All Locations");
    setCondition("All");
    setMinPrice("");
    setMaxPrice("");
    setMinStars("");
    setVerifiedOnly(false);
    setSort("newest");
    setMobileFiltersOpen(false);
    rememberMarketplaceUrl(pathname);
    startTransition(() => {
      router.push(pathname, { scroll: false });
    });
  };

  const advancedFilterCount =
    (initialLocation !== "All Locations" ? 1 : 0) +
    (initialCondition !== "All" ? 1 : 0) +
    (initialMinPrice ? 1 : 0) +
    (initialMaxPrice ? 1 : 0) +
    (initialMinStars ? 1 : 0) +
    (initialVerifiedOnly ? 1 : 0) +
    (initialSort !== "newest" ? 1 : 0);

  const hasAnyFilter =
    Boolean(initialQ) || initialCategory !== "All" || advancedFilterCount > 0;

  const isBrowseAllActive = !hasAnyFilter;

  const activeChips = [];
  if (initialQ) {
    activeChips.push({
      key: "q",
      label: `Search: "${initialQ}"`,
      onClear: () => {
        setQ("");
        applyFilters({ q: "" });
      },
    });
  }
  if (initialCategory !== "All") {
    activeChips.push({
      key: "category",
      label: initialCategory,
      onClear: () => applyFilters({ category: "All" }),
    });
  }
  if (initialLocation !== "All Locations") {
    activeChips.push({
      key: "location",
      label: initialLocation,
      onClear: () => {
        setLocation("All Locations");
        applyFilters({ location: "All Locations" });
      },
    });
  }
  if (initialCondition !== "All") {
    activeChips.push({
      key: "condition",
      label: initialCondition,
      onClear: () => {
        setCondition("All");
        applyFilters({ condition: "All" });
      },
    });
  }
  if (initialMinStars) {
    activeChips.push({
      key: "minStars",
      label: `${initialMinStars}★`,
      onClear: () => {
        setMinStars("");
        applyFilters({ minStars: "" });
      },
    });
  }
  if (initialVerifiedOnly) {
    activeChips.push({
      key: "verified",
      label: "Verified Sellers",
      onClear: () => {
        setVerifiedOnly(false);
        applyFilters({ verifiedOnly: false });
      },
    });
  }
  if (initialMinPrice || initialMaxPrice) {
    const priceLabel =
      initialMinPrice && initialMaxPrice
        ? `₦${Number(initialMinPrice).toLocaleString("en-NG")} – ₦${Number(
            initialMaxPrice
          ).toLocaleString("en-NG")}`
        : initialMinPrice
        ? `From ₦${Number(initialMinPrice).toLocaleString("en-NG")}`
        : `Up to ₦${Number(initialMaxPrice).toLocaleString("en-NG")}`;
    activeChips.push({
      key: "price",
      label: priceLabel,
      onClear: () => {
        setMinPrice("");
        setMaxPrice("");
        applyFilters({ minPrice: "", maxPrice: "" });
      },
    });
  }
  if (initialSort !== "newest") {
    const sortLabel =
      sortOptions.find((s) => s.value === initialSort)?.label || initialSort;
    activeChips.push({
      key: "sort",
      label: sortLabel,
      onClear: () => {
        setSort("newest");
        applyFilters({ sort: "newest" });
      },
    });
  }

  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:gap-6">
      {/* ================= DESKTOP LEFT SIDEBAR (Facebook Marketplace Rail) ================= */}
      <aside className="hidden lg:block lg:w-[295px] xl:w-[315px] shrink-0">
        <div className="sticky top-20 max-h-[calc(100vh-6rem)] space-y-4 overflow-y-auto rounded-2xl border border-white/[0.08] bg-forest-900/90 p-4 no-scrollbar">
          {/* Sidebar Header + Search */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <MarketplaceBackButton
                  mode="marketplace-home"
                  ariaLabel="Back to previous page"
                />
                <h1 className="truncate text-xl font-bold tracking-tight text-white">
                  Marketplace
                </h1>
              </div>
              {hasAnyFilter && (
                <button
                  type="button"
                  onClick={resetAll}
                  className="shrink-0 text-xs font-medium text-brand-400 hover:text-brand-300"
                >
                  Clear all
                </button>
              )}
            </div>

            <form onSubmit={handleSearchSubmit} className="relative mt-3">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search Marketplace"
                aria-label="Search Marketplace"
                className="w-full rounded-full border border-white/[0.1] bg-forest-950/90 py-2 pl-9 pr-8 text-sm text-slate-100 placeholder-slate-400 transition focus:border-brand-500/80 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
              {q && (
                <button
                  type="button"
                  onClick={() => {
                    setQ("");
                    if (initialQ) applyFilters({ q: "" });
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:text-white"
                >
                  <CloseIcon className="h-3.5 w-3.5" />
                </button>
              )}
            </form>
          </div>

          {/* Quick Links + Create Listing */}
          <nav aria-label="Marketplace shortcuts" className="space-y-1">
            <button
              type="button"
              onClick={resetAll}
              className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm font-medium transition ${
                isBrowseAllActive
                  ? "bg-white/[0.08] text-white"
                  : "text-slate-300 hover:bg-white/[0.05] hover:text-white"
              }`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                  isBrowseAllActive
                    ? "bg-brand-600 text-white"
                    : "bg-white/[0.08] text-slate-200"
                }`}
              >
                <ShoppingBagIcon className="h-4 w-4" />
              </span>
              <span>Browse all</span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleProtectedNav(
                  "/dashboard/messages?from=marketplace",
                  "Marketplace Inbox",
                  "Sign in to message sellers, reply to buyers, and manage your Marketplace enquiries."
                )
              }
              className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm font-medium text-slate-300 transition hover:bg-white/[0.05] hover:text-white"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-slate-200">
                <MessageSquareIcon className="h-4 w-4" />
              </span>
              <span>Inbox</span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleProtectedNav(
                  "/dashboard/saved?from=marketplace",
                  "Buying · Saved Products",
                  "Sign in to view and manage your saved Marketplace wishlist items."
                )
              }
              className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm font-medium text-slate-300 transition hover:bg-white/[0.05] hover:text-white"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-slate-200">
                <BookmarkIcon className="h-4 w-4" />
              </span>
              <span>Buying · Saved</span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleProtectedNav(
                  "/dashboard/products?from=marketplace",
                  "Selling · My Listings",
                  "Sign in to publish items, manage photos, edit prices, or mark products as sold."
                )
              }
              className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm font-medium text-slate-300 transition hover:bg-white/[0.05] hover:text-white"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-slate-200">
                <WrenchIcon className="h-4 w-4" />
              </span>
              <span>Selling · My Listings</span>
            </button>

            <div className="pt-2">
              <PublishProductTrigger
                label="Create new listing"
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-brand-500/35 bg-brand-600/20 px-4 py-2.5 text-sm font-semibold text-brand-300 transition hover:bg-brand-600/30 hover:text-white"
              />
            </div>
          </nav>

          <hr className="border-white/[0.08]" />

          {/* Filters Block (Location, Price, Condition, Seller Rating, Sort) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Filters</h2>
              {advancedFilterCount > 0 && (
                <span className="rounded-full bg-brand-600/25 px-2 py-0.5 text-[11px] font-semibold text-brand-300">
                  {advancedFilterCount} active
                </span>
              )}
            </div>

            {/* Location */}
            <div>
              <label
                htmlFor="desktop-mp-location"
                className="mb-1 flex items-center justify-between text-xs font-medium text-slate-300"
              >
                <span>Location</span>
                <span className="truncate text-[11px] font-semibold text-brand-400">
                  {location}
                </span>
              </label>
              <select
                id="desktop-mp-location"
                value={location}
                onChange={(e) => {
                  const val = e.target.value;
                  setLocation(val);
                  applyFilters({ location: val });
                }}
                className={`${INPUT_CLASS} py-2 text-xs`}
              >
                {LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>

            {/* Price Range + Quick Budget Presets */}
            <div>
              <span className="mb-1 block text-xs font-medium text-slate-300">
                Price (₦)
              </span>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {PRICE_PRESETS.map((preset) => {
                  const active =
                    String(minPrice || "") === preset.min &&
                    String(maxPrice || "") === preset.max;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setMinPrice(preset.min);
                        setMaxPrice(preset.max);
                        applyFilters({
                          minPrice: preset.min,
                          maxPrice: preset.max,
                        });
                      }}
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-medium transition ${
                        active
                          ? "border-brand-500/50 bg-brand-600/20 text-brand-300"
                          : "border-white/[0.08] bg-white/[0.03] text-slate-400 hover:border-white/20 hover:text-white"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min="0"
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  placeholder="Min"
                  aria-label="Minimum price"
                  className={`${INPUT_CLASS} py-2 text-xs`}
                />
                <input
                  type="number"
                  min="0"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  placeholder="Max"
                  aria-label="Maximum price"
                  className={`${INPUT_CLASS} py-2 text-xs`}
                />
              </div>
              {invalidPriceRange && (
                <p className="mt-1.5 text-[11px] font-medium text-rose-300">
                  Min price cannot be greater than Max price.
                </p>
              )}
            </div>

            {/* Condition */}
            <div>
              <label
                htmlFor="desktop-mp-condition"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                Condition
              </label>
              <select
                id="desktop-mp-condition"
                value={condition}
                onChange={(e) => {
                  const val = e.target.value;
                  setCondition(val);
                  applyFilters({ condition: val });
                }}
                className={`${INPUT_CLASS} py-2 text-xs`}
              >
                {conditions.map((cond) => (
                  <option key={cond} value={cond}>
                    {cond === "All" ? "Any Condition" : cond}
                  </option>
                ))}
              </select>
            </div>

            {/* Seller Rating */}
            <div>
              <label
                htmlFor="desktop-mp-stars"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                Seller Rating
              </label>
              <select
                id="desktop-mp-stars"
                value={minStars}
                onChange={(e) => {
                  const val = e.target.value;
                  setMinStars(val);
                  applyFilters({ minStars: val });
                }}
                className={`${INPUT_CLASS} py-2 text-xs`}
              >
                {STAR_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Sort By */}
            <div>
              <label
                htmlFor="desktop-mp-sort"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                Sort by
              </label>
              <select
                id="desktop-mp-sort"
                value={sort}
                onChange={(e) => {
                  const val = e.target.value;
                  setSort(val);
                  applyFilters({ sort: val });
                }}
                className={`${INPUT_CLASS} py-2 text-xs`}
              >
                {sortOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Verified Sellers Toggle */}
            <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs text-slate-200 transition hover:bg-white/[0.06]">
              <span className="flex items-center gap-1.5 font-medium">
                <CheckCircleIcon className="h-3.5 w-3.5 text-brand-400" />
                Verified Sellers Only
              </span>
              <input
                type="checkbox"
                checked={verifiedOnly}
                onChange={(e) => {
                  const next = e.target.checked;
                  setVerifiedOnly(next);
                  applyFilters({ verifiedOnly: next });
                }}
                className="h-4 w-4 accent-brand-500"
              />
            </label>

            <button
              type="button"
              disabled={invalidPriceRange || isPending}
              onClick={() => applyFilters({ q, minPrice, maxPrice, verifiedOnly })}
              className="btn-primary w-full py-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isPending ? "Applying…" : "Apply Filters"}
            </button>
          </div>

          <hr className="border-white/[0.08]" />

          {/* Categories Vertical List (Facebook Marketplace style) */}
          <div>
            <h2 className="mb-2 text-sm font-semibold text-white">
              Categories
            </h2>
            <ul className="space-y-1">
              {categories.map((cat) => {
                const active = initialCategory === cat;
                return (
                  <li key={cat}>
                    <button
                      type="button"
                      onClick={() => applyFilters({ category: cat })}
                      className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm font-medium transition ${
                        active
                          ? "bg-white/[0.08] text-white"
                          : "text-slate-300 hover:bg-white/[0.05] hover:text-white"
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                          active
                            ? "bg-brand-600 text-white"
                            : "bg-white/[0.08] text-slate-200"
                        }`}
                      >
                        <CategorySvg category={cat} className="h-4 w-4" />
                      </span>
                      <span className="truncate">
                        {cat === "All" ? "All Categories" : cat}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </aside>

      {/* ================= RIGHT MAIN FEED + MOBILE HEADER ================= */}
      <section className="min-w-0 flex-1 space-y-4">
        {/* Mobile-only Header & App Action Strip */}
        <div className="space-y-3 lg:hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <MarketplaceBackButton
                mode="marketplace-home"
                ariaLabel="Back to previous page"
              />
              <h1 className="truncate text-xl font-bold tracking-tight text-white sm:text-2xl">
                Marketplace
              </h1>
            </div>
            <PublishProductTrigger
              label="Sell"
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white ring-1 ring-inset ring-white/15 hover:bg-brand-700 active:scale-95"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() =>
                handleProtectedNav(
                  "/dashboard/saved?from=marketplace",
                  "Buying · Saved Products",
                  "Sign in to view and manage your saved Marketplace wishlist items."
                )
              }
              className="flex min-h-[38px] min-w-0 items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] px-2 text-xs font-medium text-slate-200 transition hover:bg-white/[0.08] active:scale-95"
            >
              <BookmarkIcon className="h-3.5 w-3.5 shrink-0 text-brand-400" />
              <span className="truncate">Saved</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleProtectedNav(
                  "/dashboard/products?from=marketplace",
                  "Selling · My Listings",
                  "Sign in to publish items, manage photos, edit prices, or mark products as sold."
                )
              }
              className="flex min-h-[38px] min-w-0 items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] px-2 text-xs font-medium text-slate-200 transition hover:bg-white/[0.08] active:scale-95"
            >
              <WrenchIcon className="h-3.5 w-3.5 shrink-0 text-brand-400" />
              <span className="truncate">My Listings</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleProtectedNav(
                  "/dashboard/messages?from=marketplace",
                  "Marketplace Inbox",
                  "Sign in to message sellers, reply to buyers, and manage your Marketplace enquiries."
                )
              }
              className="flex min-h-[38px] min-w-0 items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] px-2 text-xs font-medium text-slate-200 transition hover:bg-white/[0.08] active:scale-95"
            >
              <MessageSquareIcon className="h-3.5 w-3.5 shrink-0 text-brand-400" />
              <span className="truncate">Inbox</span>
            </button>
          </div>

          {/* Mobile Search + Filter Toggle */}
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <div className="relative flex-1">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search Marketplace"
                aria-label="Search Marketplace"
                className="w-full rounded-full border border-white/[0.12] bg-forest-950/90 py-2.5 pl-9 pr-8 text-sm text-slate-100 placeholder-slate-400 focus:border-brand-500/80 focus:outline-none"
              />
              {q && (
                <button
                  type="button"
                  onClick={() => {
                    setQ("");
                    if (initialQ) applyFilters({ q: "" });
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  <CloseIcon className="h-4 w-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileFiltersOpen((prev) => !prev)}
              aria-expanded={mobileFiltersOpen}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2.5 text-xs font-semibold transition ${
                mobileFiltersOpen || advancedFilterCount > 0
                  ? "border-brand-500/50 bg-brand-600/20 text-brand-300"
                  : "border-white/[0.12] bg-white/[0.05] text-slate-200 hover:bg-white/[0.08]"
              }`}
            >
              <FilterSlidersIcon className="h-4 w-4" />
              <span>Filter</span>
              {advancedFilterCount > 0 && (
                <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white">
                  {advancedFilterCount}
                </span>
              )}
              <ChevronDownIcon
                className={`h-3.5 w-3.5 transition-transform ${
                  mobileFiltersOpen ? "rotate-180" : ""
                }`}
              />
            </button>
          </form>

          {/* Mobile Horizontal Category Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {categories.map((cat) => {
              const active = initialCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => applyFilters({ category: cat })}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-brand-600 text-white"
                      : "border border-white/[0.1] bg-white/[0.04] text-slate-300 hover:bg-white/[0.08] hover:text-white"
                  }`}
                >
                  <CategorySvg category={cat} className="h-3.5 w-3.5" />
                  <span>{cat === "All" ? "All Categories" : cat}</span>
                </button>
              );
            })}
          </div>

          {/* Quick Campus Pickup Spot Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            <span className="shrink-0 text-[11px] font-medium text-slate-400">
              Pickup:
            </span>
            {["All Locations", "Main Gate", "Library", "Hostel", "Umudike"].map((spot) => {
              const active = initialLocation === spot;
              return (
                <button
                  key={spot}
                  type="button"
                  onClick={() => {
                    setLocation(spot);
                    applyFilters({ location: spot });
                  }}
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                    active
                      ? "bg-brand-600/25 text-brand-300 ring-1 ring-inset ring-brand-500/40"
                      : "border border-white/[0.08] bg-white/[0.03] text-slate-300 hover:bg-white/[0.08] hover:text-white"
                  }`}
                >
                  {spot === "All Locations" ? "Any Spot" : spot}
                </button>
              );
            })}
          </div>

          {/* Mobile Filter Bottom Sheet Drawer */}
          {mobileFiltersOpen && (
            <div
              className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs lg:hidden"
              role="dialog"
              aria-modal="true"
              aria-label="Marketplace Filters"
              onClick={(e) => {
                if (e.target === e.currentTarget) setMobileFiltersOpen(false);
              }}
            >
              <div className="pop-in flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-white/[0.12] bg-forest-900 shadow-2xl">
                <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3.5">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-white">Filters &amp; Sort</h2>
                    {advancedFilterCount > 0 && (
                      <span className="rounded-full bg-brand-600/25 px-2 py-0.5 text-[11px] font-semibold text-brand-300">
                        {advancedFilterCount} active
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileFiltersOpen(false)}
                    aria-label="Close filters"
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.1] bg-white/[0.04] text-slate-300 hover:text-white"
                  >
                    <CloseIcon className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 overflow-y-auto px-4 py-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="mobile-mp-location"
                      className="mb-1 block text-xs font-medium text-slate-300"
                    >
                      Location
                    </label>
                    <select
                      id="mobile-mp-location"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      className={INPUT_CLASS}
                    >
                      {LOCATIONS.map((loc) => (
                        <option key={loc} value={loc}>
                          {loc}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="mobile-mp-condition"
                      className="mb-1 block text-xs font-medium text-slate-300"
                    >
                      Condition
                    </label>
                    <select
                      id="mobile-mp-condition"
                      value={condition}
                      onChange={(e) => setCondition(e.target.value)}
                      className={INPUT_CLASS}
                    >
                      {conditions.map((cond) => (
                        <option key={cond} value={cond}>
                          {cond === "All" ? "Any Condition" : cond}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="mobile-mp-stars"
                      className="mb-1 block text-xs font-medium text-slate-300"
                    >
                      Seller Rating
                    </label>
                    <select
                      id="mobile-mp-stars"
                      value={minStars}
                      onChange={(e) => setMinStars(e.target.value)}
                      className={INPUT_CLASS}
                    >
                      {STAR_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="mobile-mp-sort"
                      className="mb-1 block text-xs font-medium text-slate-300"
                    >
                      Sort by
                    </label>
                    <select
                      id="mobile-mp-sort"
                      value={sort}
                      onChange={(e) => setSort(e.target.value)}
                      className={INPUT_CLASS}
                    >
                      {sortOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <span className="mb-1 block text-xs font-medium text-slate-300">
                      Price Range (₦)
                    </span>
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {PRICE_PRESETS.map((preset) => {
                        const active =
                          String(minPrice || "") === preset.min &&
                          String(maxPrice || "") === preset.max;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => {
                              setMinPrice(preset.min);
                              setMaxPrice(preset.max);
                            }}
                            className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                              active
                                ? "border-brand-500/50 bg-brand-600/20 text-brand-300"
                                : "border-white/[0.08] bg-white/[0.03] text-slate-300 hover:text-white"
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        min="0"
                        value={minPrice}
                        onChange={(e) => setMinPrice(e.target.value)}
                        placeholder="Min ₦"
                        aria-label="Minimum price"
                        className={INPUT_CLASS}
                      />
                      <input
                        type="number"
                        min="0"
                        value={maxPrice}
                        onChange={(e) => setMaxPrice(e.target.value)}
                        placeholder="Max ₦"
                        aria-label="Maximum price"
                        className={INPUT_CLASS}
                      />
                    </div>
                    {invalidPriceRange && (
                      <p className="mt-1.5 text-[11px] font-medium text-rose-300">
                        Min price cannot be greater than Max price.
                      </p>
                    )}
                  </div>

                  <label className="sm:col-span-2 flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2.5 text-xs text-slate-200">
                    <span className="flex items-center gap-1.5 font-medium">
                      <CheckCircleIcon className="h-4 w-4 text-brand-400" />
                      Verified Sellers Only
                    </span>
                    <input
                      type="checkbox"
                      checked={verifiedOnly}
                      onChange={(e) => setVerifiedOnly(e.target.checked)}
                      className="h-4 w-4 accent-brand-500"
                    />
                  </label>
                </div>

                <div
                  className="flex items-center justify-between gap-2 border-t border-white/[0.08] bg-forest-950/90 px-4 py-3"
                  style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
                >
                  <button
                    type="button"
                    onClick={resetAll}
                    className="btn-ghost min-h-[40px]"
                  >
                    Clear All
                  </button>
                  <button
                    type="button"
                    disabled={invalidPriceRange || isPending}
                    onClick={() =>
                      applyFilters(
                        { q, location, condition, minPrice, maxPrice, minStars, verifiedOnly, sort },
                        { closeMobile: true }
                      )
                    }
                    className="btn-primary min-h-[40px] px-6 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isPending ? "Applying…" : "Apply Filters"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Load Error Banner */}
        {loadError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
          >
            <span className="inline-flex items-center gap-2">
              <AlertIcon className="h-4 w-4 shrink-0" />
              <span>{loadError}</span>
            </span>
            <button
              type="button"
              onClick={() => router.refresh()}
              className="rounded-lg border border-rose-400/30 bg-rose-500/15 px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-rose-500/25"
            >
              Try Again
            </button>
          </div>
        )}

        {/* Matching Product Count & Clear All Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <span className="font-semibold tabular-nums text-white">
              {products.length} {products.length === 1 ? "product" : "products"}
            </span>
            {hasAnyFilter && (
              <span className="text-slate-400">matching your filters</span>
            )}
            {isPending && (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-brand-400">
                <span className="h-3 w-3 animate-spin rounded-full border-2 border-brand-400 border-t-transparent" />
                Updating…
              </span>
            )}
          </div>
          {hasAnyFilter && (
            <button
              type="button"
              onClick={resetAll}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-400 transition hover:text-brand-300"
            >
              <CloseIcon className="h-3.5 w-3.5" />
              <span>Clear all filters</span>
            </button>
          )}
        </div>

        {/* Dismissible Active Filter Chips */}
        {activeChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onClear}
                className="inline-flex items-center gap-1.5 rounded-full border border-brand-500/30 bg-brand-600/15 px-3 py-1 text-xs font-medium text-brand-200 transition hover:bg-brand-600/25 hover:text-white"
              >
                <span>{chip.label}</span>
                <CloseIcon className="h-3 w-3" />
              </button>
            ))}
            <button
              type="button"
              onClick={resetAll}
              className="text-xs font-medium text-slate-400 hover:text-white"
            >
              Clear all
            </button>
          </div>
        )}

        {/* Product Grid */}
        {products.length === 0 ? (
          <EmptyState
            icon="🛒"
            title={
              hasAnyFilter
                ? "No marketplace products match your filters"
                : "No marketplace products listed yet"
            }
            description={
              hasAnyFilter
                ? "Try widening your price range, changing the category, or searching with different keywords."
                : "Be the first to list an item for sale around MOUAU, Umudike, and Umuahia."
            }
            resetHref={hasAnyFilter ? "/marketplace" : undefined}
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4">
            {products.map((item) => (
              <MarketplaceGridCard
                key={item.id}
                item={item}
                referenceNowMs={referenceNowMs}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
