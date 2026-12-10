"use client";

import { useState, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { LOCATIONS } from "@/lib/constants/locations";
import { INPUT_CLASS } from "@/lib/utils/format";

export function UrlFilterBar({
  initialQ = "",
  initialLocation = "All Locations",
  initialCategory = "All",
  initialMinPrice = "",
  initialMaxPrice = "",
  initialSort = "",
  categoryParamName = "category",
  categories = [],
  sortOptions = [],
  showLocation = true,
  showPriceRange = false,
  searchPlaceholder = "Search listings…",
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = useState(initialQ);
  const [location, setLocation] = useState(initialLocation);
  const [locDropdownOpen, setLocDropdownOpen] = useState(false);
  const [locQuery, setLocQuery] = useState(
    initialLocation === "All Locations" ? "" : initialLocation
  );
  const [minPrice, setMinPrice] = useState(initialMinPrice);
  const [maxPrice, setMaxPrice] = useState(initialMaxPrice);
  const [sort, setSort] = useState(initialSort);

  // Keep local form inputs synced when URL searchParams change (Reset, Back/Forward, Navbar search)
  useEffect(() => {
    setQ(initialQ);
  }, [initialQ]);

  useEffect(() => {
    setLocation(initialLocation);
    setLocQuery(initialLocation === "All Locations" ? "" : initialLocation);
  }, [initialLocation]);

  useEffect(() => {
    setMinPrice(initialMinPrice);
  }, [initialMinPrice]);

  useEffect(() => {
    setMaxPrice(initialMaxPrice);
  }, [initialMaxPrice]);

  useEffect(() => {
    setSort(initialSort);
  }, [initialSort]);

  const pushParams = (overrides = {}) => {
    const params = new URLSearchParams();
    const nextQ = overrides.q !== undefined ? overrides.q : q;
    const nextLoc = overrides.location !== undefined ? overrides.location : location;
    const nextCat =
      overrides.category !== undefined ? overrides.category : initialCategory;
    const nextMin =
      overrides.minPrice !== undefined ? overrides.minPrice : minPrice;
    const nextMax =
      overrides.maxPrice !== undefined ? overrides.maxPrice : maxPrice;
    const nextSort = overrides.sort !== undefined ? overrides.sort : sort;

    if (nextQ && nextQ.trim()) params.set("q", nextQ.trim());
    if (showLocation && nextLoc && nextLoc !== "All Locations") {
      params.set("location", nextLoc);
    }
    if (nextCat && nextCat !== "All") {
      params.set(categoryParamName, nextCat);
    }
    if (showPriceRange && nextMin !== "") params.set("minPrice", nextMin);
    if (showPriceRange && nextMax !== "") params.set("maxPrice", nextMax);
    if (sortOptions.length > 0 && nextSort && nextSort !== sortOptions[0]?.value) {
      params.set("sort", nextSort);
    }

    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    pushParams();
  };

  const hasActiveFilters =
    Boolean(initialQ) ||
    (showLocation && initialLocation !== "All Locations") ||
    initialCategory !== "All" ||
    Boolean(initialMinPrice) ||
    Boolean(initialMaxPrice) ||
    (sortOptions.length > 0 &&
      Boolean(initialSort) &&
      initialSort !== sortOptions[0]?.value);

  return (
    <div className="space-y-3.5">
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-white/[0.08] bg-forest-900/80 p-4"
      >
        <div className="grid gap-3 md:grid-cols-12">
          <div className={showLocation ? "md:col-span-5" : "md:col-span-9"}>
            <label htmlFor="filter-q" className="sr-only">
              Search
            </label>
            <input
              id="filter-q"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={searchPlaceholder}
              className={INPUT_CLASS}
            />
          </div>

          {showLocation && (
            <div className="relative md:col-span-4">
              <label htmlFor="filter-location" className="sr-only">
                Filter by location
              </label>
              <input
                id="filter-location"
                type="text"
                value={locQuery}
                onFocus={() => setLocDropdownOpen(true)}
                onBlur={() => setTimeout(() => setLocDropdownOpen(false), 150)}
                onChange={(e) => {
                  const val = e.target.value;
                  setLocQuery(val);
                  setLocation(val.trim() || "All Locations");
                  setLocDropdownOpen(true);
                }}
                placeholder="All Locations (search e.g. Lagos)…"
                className={INPUT_CLASS}
              />
              {locDropdownOpen && (
                <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-52 overflow-y-auto rounded-xl border border-white/[0.14] bg-[#0b140c] p-1 text-xs shadow-2xl">
                  {LOCATIONS.filter((loc) => {
                    const term = locQuery.trim().toLowerCase();
                    if (!term) return true;
                    return loc.toLowerCase().includes(term);
                  }).map((loc) => (
                    <button
                      key={loc}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setLocation(loc);
                        setLocQuery(loc === "All Locations" ? "" : loc);
                        setLocDropdownOpen(false);
                        pushParams({ location: loc });
                      }}
                      className={`block w-full rounded-lg px-3 py-1.5 text-left transition ${
                        location === loc
                          ? "bg-brand-600/20 font-semibold text-brand-300"
                          : "text-slate-200 hover:bg-white/[0.07]"
                      }`}
                    >
                      {loc}
                    </button>
                  ))}
                  {locQuery.trim() &&
                    !LOCATIONS.some(
                      (l) => l.toLowerCase() === locQuery.trim().toLowerCase()
                    ) && (
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          const custom = locQuery.trim();
                          setLocation(custom);
                          setLocQuery(custom);
                          setLocDropdownOpen(false);
                          pushParams({ location: custom });
                        }}
                        className="block w-full rounded-lg px-3 py-1.5 text-left font-medium text-brand-300 hover:bg-brand-600/15"
                      >
                        Search &ldquo;{locQuery.trim()}&rdquo;
                      </button>
                    )}
                </div>
              )}
            </div>
          )}

          <div className="flex gap-2 md:col-span-3">
            <button type="submit" className="btn-primary flex-1">
              Apply Filters
            </button>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setQ("");
                  setLocation("All Locations");
                  setMinPrice("");
                  setMaxPrice("");
                  setSort(sortOptions[0]?.value || "");
                  router.push(pathname);
                }}
                className="btn-secondary px-3"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {(showPriceRange || sortOptions.length > 0) && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {showPriceRange && (
              <>
                <div>
                  <label
                    htmlFor="filter-min-price"
                    className="mb-1 block text-[11px] font-medium text-slate-400"
                  >
                    Min Price (₦)
                  </label>
                  <input
                    id="filter-min-price"
                    type="number"
                    min="0"
                    step="500"
                    value={minPrice}
                    onChange={(e) => setMinPrice(e.target.value)}
                    placeholder="e.g. 5000"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label
                    htmlFor="filter-max-price"
                    className="mb-1 block text-[11px] font-medium text-slate-400"
                  >
                    Max Price (₦)
                  </label>
                  <input
                    id="filter-max-price"
                    type="number"
                    min="0"
                    step="500"
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(e.target.value)}
                    placeholder="e.g. 250000"
                    className={INPUT_CLASS}
                  />
                </div>
              </>
            )}

            {sortOptions.length > 0 && (
              <div>
                <label
                  htmlFor="filter-sort"
                  className="mb-1 block text-[11px] font-medium text-slate-400"
                >
                  Sort By
                </label>
                <select
                  id="filter-sort"
                  value={sort || sortOptions[0].value}
                  onChange={(e) => {
                    setSort(e.target.value);
                    pushParams({ sort: e.target.value });
                  }}
                  className={INPUT_CLASS}
                >
                  {sortOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}
      </form>

      {categories.length > 0 && (
        <div
          className="no-scrollbar flex gap-2 overflow-x-auto pb-1"
          role="group"
          aria-label="Category filter"
        >
          {categories.map((cat) => {
            const active = initialCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => pushParams({ category: cat })}
                className={`shrink-0 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? "bg-brand-600 text-white ring-1 ring-inset ring-white/15"
                    : "border border-white/[0.08] bg-forest-900/80 text-slate-300 hover:border-white/20 hover:text-white"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
