"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter, usePathname } from "next/navigation";
import { LOCATIONS } from "@/lib/constants/locations";
import { INPUT_CLASS } from "@/lib/utils/format";

const EMPTY_FILTERS = [];

export function UrlFilterBar({
  initialQ = "",
  initialLocation = "All Locations",
  initialCategory = "All",
  defaultCategory = "All",
  initialCondition = "All",
  initialMinPrice = "",
  initialMaxPrice = "",
  initialMinStars = "",
  initialSort = "",
  categoryParamName = "category",
  categories = EMPTY_FILTERS,
  conditionOptions = EMPTY_FILTERS,
  sortOptions = EMPTY_FILTERS,
  extraFilters = EMPTY_FILTERS,
  showLocation = true,
  showPriceRange = false,
  showRatingFilter = false,
  collapsibleFilters = false,
  submitLabel = "",
  searchPlaceholder = "Search listings…",
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = useState(initialQ);
  const autoClearingRef = useRef(false);
  const [location, setLocation] = useState(initialLocation);
  const [locDropdownOpen, setLocDropdownOpen] = useState(false);
  const [locQuery, setLocQuery] = useState(
    initialLocation === "All Locations" ? "" : initialLocation
  );
  const [condition, setCondition] = useState(initialCondition);
  const [minPrice, setMinPrice] = useState(initialMinPrice);
  const [maxPrice, setMaxPrice] = useState(initialMaxPrice);
  const [minStars, setMinStars] = useState(initialMinStars);
  const [sort, setSort] = useState(initialSort);
  const [extraValues, setExtraValues] = useState(() =>
    Object.fromEntries(extraFilters.map((filter) => [filter.param, filter.value ?? "All"]))
  );

  const hasInitialAdvancedFilters =
    (showLocation && initialLocation !== "All Locations") ||
    (conditionOptions.length > 0 && initialCondition !== "All") ||
    (showPriceRange && (Boolean(initialMinPrice) || Boolean(initialMaxPrice))) ||
    (showRatingFilter && Boolean(initialMinStars)) ||
    (sortOptions.length > 0 &&
      Boolean(initialSort) &&
      initialSort !== sortOptions[0]?.value) ||
    extraFilters.some((filter) => filter.value && filter.value !== "All");

  const [filtersOpen, setFiltersOpen] = useState(
    !collapsibleFilters || hasInitialAdvancedFilters
  );

  // Keep local form inputs synced when URL searchParams change (Reset, Back/Forward, Navbar search)
  useEffect(() => {
    if (autoClearingRef.current) {
      autoClearingRef.current = false;
      // Preserve text if the user already started typing a new query while auto-clearing finished.
      setQ((prev) => (prev && initialQ === "" ? prev : initialQ));
      return;
    }
    setQ(initialQ);
  }, [initialQ]);

  useEffect(() => {
    setLocation(initialLocation);
    setLocQuery(initialLocation === "All Locations" ? "" : initialLocation);
  }, [initialLocation]);

  useEffect(() => {
    setCondition(initialCondition);
  }, [initialCondition]);

  useEffect(() => {
    setMinPrice(initialMinPrice);
  }, [initialMinPrice]);

  useEffect(() => {
    setMaxPrice(initialMaxPrice);
  }, [initialMaxPrice]);

  useEffect(() => {
    setMinStars(initialMinStars);
  }, [initialMinStars]);

  useEffect(() => {
    setSort(initialSort);
  }, [initialSort]);

  const extraFiltersKey = JSON.stringify(
    extraFilters.map((filter) => [filter.param, filter.value ?? "All"])
  );

  useEffect(() => {
    const next = Object.fromEntries(
      extraFilters.map((filter) => [filter.param, filter.value ?? "All"])
    );
    setExtraValues((prev) => {
      const prevKeys = Object.keys(prev);
      const nextKeys = Object.keys(next);
      if (
        prevKeys.length === nextKeys.length &&
        nextKeys.every((k) => prev[k] === next[k])
      ) {
        return prev;
      }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extraFiltersKey]);

  const pushParams = (overrides = {}) => {
    const params = new URLSearchParams();
    const nextQ = overrides.q !== undefined ? overrides.q : q;
    const nextLoc = overrides.location !== undefined ? overrides.location : location;
    const nextCat =
      overrides.category !== undefined ? overrides.category : initialCategory;
    const nextCond =
      overrides.condition !== undefined ? overrides.condition : condition;
    const nextMin =
      overrides.minPrice !== undefined ? overrides.minPrice : minPrice;
    const nextMax =
      overrides.maxPrice !== undefined ? overrides.maxPrice : maxPrice;
    const nextStars =
      overrides.minStars !== undefined ? overrides.minStars : minStars;
    const nextSort = overrides.sort !== undefined ? overrides.sort : sort;

    if (nextQ && nextQ.trim()) params.set("q", nextQ.trim());
    if (showLocation && nextLoc && nextLoc !== "All Locations") {
      params.set("location", nextLoc);
    }
    if (nextCat && nextCat !== defaultCategory && nextCat !== "All") {
      params.set(categoryParamName, nextCat);
    }
    if (conditionOptions.length > 0 && nextCond && nextCond !== "All") {
      params.set("condition", nextCond);
    }
    if (showPriceRange && nextMin !== "") params.set("minPrice", nextMin);
    if (showPriceRange && nextMax !== "") params.set("maxPrice", nextMax);
    if (showRatingFilter && nextStars !== "") params.set("minStars", nextStars);
    if (sortOptions.length > 0 && nextSort && nextSort !== sortOptions[0]?.value) {
      params.set("sort", nextSort);
    }
    const nextExtra = { ...extraValues, ...(overrides.extraFilters || {}) };
    setExtraValues(nextExtra);
    for (const filter of extraFilters) {
      const value = nextExtra[filter.param] ?? filter.value ?? "All";
      if (value && value !== "All") params.set(filter.param, value);
    }

    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  };

  const handleSearchChange = (e) => {
    const nextValue = e.target.value;
    setQ(nextValue);
    if (nextValue === "" && initialQ.trim()) {
      autoClearingRef.current = true;
      pushParams({ q: "" });
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    autoClearingRef.current = false;
    pushParams();
  };

  const handleReset = () => {
    autoClearingRef.current = false;
    setQ("");
    setLocation("All Locations");
    setLocQuery("");
    setCondition("All");
    setMinPrice("");
    setMaxPrice("");
    setMinStars("");
    setSort(sortOptions[0]?.value || "");
    setExtraValues(Object.fromEntries(extraFilters.map((filter) => [filter.param, "All"])));
    router.push(pathname);
  };

  const activeAdvancedCount = [
    showLocation && initialLocation !== "All Locations",
    conditionOptions.length > 0 && initialCondition !== "All",
    showPriceRange && Boolean(initialMinPrice),
    showPriceRange && Boolean(initialMaxPrice),
    showRatingFilter && Boolean(initialMinStars),
    sortOptions.length > 0 &&
      Boolean(initialSort) &&
      initialSort !== sortOptions[0]?.value,
    ...extraFilters.map((filter) => filter.value && filter.value !== "All"),
  ].filter(Boolean).length;

  const hasActiveFilters =
    Boolean(initialQ) ||
    (initialCategory !== defaultCategory && initialCategory !== "All") ||
    activeAdvancedCount > 0;

  const locationField = showLocation && (
    <div className="relative">
      <label
        htmlFor="filter-location"
        className={collapsibleFilters ? "mb-1 block text-[11px] font-medium text-slate-400" : "sr-only"}
      >
        Location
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
        placeholder="All Locations (search e.g. Umudike, Lagos)…"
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
  );

  return (
    <div className="min-w-0 w-full space-y-3.5">
      <form
        onSubmit={handleSubmit}
        className="min-w-0 max-w-full rounded-xl border border-white/[0.08] bg-forest-900/80 p-3.5 sm:p-4"
      >
        {collapsibleFilters ? (
          <>
            {/* Compact Search + Filter Bar (Mobile & Desktop) */}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <label htmlFor="filter-q" className="sr-only">
                  Search
                </label>
                <input
                  id="filter-q"
                  type="search"
                  value={q}
                  onChange={handleSearchChange}
                  placeholder={searchPlaceholder}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFiltersOpen((v) => !v)}
                  aria-expanded={filtersOpen}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2.5 text-xs font-semibold transition ${
                    filtersOpen || activeAdvancedCount > 0
                      ? "border-brand-500/45 bg-brand-600/15 text-brand-200"
                      : "border-white/[0.12] bg-forest-950/90 text-slate-200 hover:border-white/25 hover:text-white"
                  }`}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <line x1="4" y1="6" x2="20" y2="6" />
                    <line x1="7" y1="12" x2="17" y2="12" />
                    <line x1="10" y1="18" x2="14" y2="18" />
                  </svg>
                  <span>Filter</span>
                  {activeAdvancedCount > 0 && (
                    <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-500 px-1 text-[10px] font-bold text-forest-950">
                      {activeAdvancedCount}
                    </span>
                  )}
                </button>

                <button type="submit" className="btn-primary flex-1 px-4 py-2.5 sm:flex-none">
                  Search
                </button>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="btn-secondary px-3 py-2.5"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            {/* Expandable Filter Panel */}
            {filtersOpen && (
              <div className="mt-3.5 border-t border-white/[0.08] pt-3.5">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {locationField}

                  {conditionOptions.length > 0 && (
                    <div>
                      <label
                        htmlFor="filter-condition"
                        className="mb-1 block text-[11px] font-medium text-slate-400"
                      >
                        Condition
                      </label>
                      <select
                        id="filter-condition"
                        value={condition}
                        onChange={(e) => {
                          setCondition(e.target.value);
                          pushParams({ condition: e.target.value });
                        }}
                        className={INPUT_CLASS}
                      >
                        {conditionOptions.map((c) => (
                          <option key={c} value={c}>
                            {c === "All" ? "All Conditions" : c}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {showRatingFilter && (
                    <div>
                      <label
                        htmlFor="filter-min-stars"
                        className="mb-1 block text-[11px] font-medium text-slate-400"
                      >
                        Seller Rating
                      </label>
                      <select
                        id="filter-min-stars"
                        value={minStars}
                        onChange={(e) => {
                          setMinStars(e.target.value);
                          pushParams({ minStars: e.target.value });
                        }}
                        className={INPUT_CLASS}
                      >
                        <option value="">Any Seller Rating</option>
                        <option value="1">1★</option>
                        <option value="2">2★</option>
                        <option value="3">3★</option>
                        <option value="4">4★</option>
                        <option value="5">5★</option>
                      </select>
                    </div>
                  )}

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

                <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleReset}
                      className="btn-ghost px-3 py-1.5 text-xs"
                    >
                      Clear All
                    </button>
                  )}
                  <button type="submit" className="btn-primary px-4 py-1.5 text-xs">
                    Apply Filters
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            {(() => {
              const isSimpleSearchOnly =
                !showLocation &&
                !showPriceRange &&
                conditionOptions.length === 0 &&
                sortOptions.length === 0;
              const resolvedSubmitLabel =
                submitLabel || (isSimpleSearchOnly ? "Search" : "Apply Filters");

              if (isSimpleSearchOnly) {
                return (
                  <div className="flex min-w-0 items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <label htmlFor="filter-q" className="sr-only">
                        Search
                      </label>
                      <input
                        id="filter-q"
                        type="search"
                        value={q}
                        onChange={handleSearchChange}
                        placeholder={searchPlaceholder}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <button
                      type="submit"
                      className="btn-primary shrink-0 px-4 py-2.5"
                    >
                      {resolvedSubmitLabel}
                    </button>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={handleReset}
                        className="btn-secondary shrink-0 px-3 py-2.5"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                );
              }

              return (
                <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-12">
                  <div className={`min-w-0 ${showLocation ? "md:col-span-5" : "md:col-span-9"}`}>
                    <label htmlFor="filter-q" className="sr-only">
                      Search
                    </label>
                    <input
                      id="filter-q"
                      type="search"
                      value={q}
                      onChange={handleSearchChange}
                      placeholder={searchPlaceholder}
                      className={INPUT_CLASS}
                    />
                  </div>

                  {showLocation && <div className="min-w-0 md:col-span-4">{locationField}</div>}

                  <div className="flex min-w-0 gap-2 md:col-span-3">
                    <button type="submit" className="btn-primary flex-1">
                      {resolvedSubmitLabel}
                    </button>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={handleReset}
                        className="btn-secondary px-3"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}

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
          </>
        )}

        {extraFilters.length > 0 && (
          <div className="mt-3 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {extraFilters.map((filter) => (
              <div key={filter.param} className="min-w-0">
                <label htmlFor={`filter-${filter.param}`} className="mb-1 block text-[11px] font-medium text-slate-400">
                  {filter.label}
                </label>
                <select
                  id={`filter-${filter.param}`}
                  value={extraValues[filter.param] ?? filter.value ?? "All"}
                  onChange={(event) => pushParams({ extraFilters: { [filter.param]: event.target.value } })}
                  className={`${INPUT_CLASS} min-w-0 max-w-full truncate`}
                >
                  <option value="All">All {filter.label}s</option>
                  {filter.options.map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}
      </form>

      {categories.length > 0 && (
        <div className="relative">
          <div
            className="no-scrollbar flex gap-2 overflow-x-auto pb-1 pr-6"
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
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-forest-950 to-transparent"
          />
        </div>
      )}
    </div>
  );
}
