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
      className="mt-6 flex flex-col gap-2 sm:flex-row sm:items-center"
    >
      <label htmlFor="home-search-input" className="sr-only">
        Search MOUAU Connect
      </label>
      <div className="relative flex-1">
        <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          id="home-search-input"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search laptops, jobs, events, lodges, scholarships…"
          className="w-full rounded-lg border border-white/[0.12] bg-forest-950/90 py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-400/80 transition focus:border-brand-500/80 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
        />
      </div>
      <button
        type="submit"
        className="btn-primary px-5 py-2.5 text-sm"
      >
        Search
      </button>
    </form>
  );
}
