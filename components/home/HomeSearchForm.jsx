"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SearchIcon } from "@/components/ui/Icons";

export function HomeSearchForm() {
  const [query, setQuery] = useState("");
  const router = useRouter();

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = query.trim();
    router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/search");
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-4 flex items-center gap-2 sm:mt-6"
    >
      <label htmlFor="home-search-input" className="sr-only">
        Search MOUAU Connect
      </label>
      <div className="relative min-w-0 flex-1">
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 sm:left-3.5 sm:h-4 sm:w-4" />
        <input
          id="home-search-input"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search laptops, jobs, events, lodges…"
          className="w-full rounded-lg border border-white/[0.12] bg-forest-950/90 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-400/80 transition focus:border-brand-500/80 focus:outline-none focus:ring-2 focus:ring-brand-500/20 sm:py-2.5 sm:pl-10 sm:pr-4 sm:text-sm"
        />
      </div>
      <button
        type="submit"
        className="btn-primary shrink-0 px-4 py-2 text-xs sm:px-5 sm:py-2.5 sm:text-sm"
      >
        Search
      </button>
    </form>
  );
}
