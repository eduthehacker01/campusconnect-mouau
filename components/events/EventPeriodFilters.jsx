"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

const periods = [
  ["", "Any time"],
  ["today", "Today"],
  ["week", "This week"],
  ["month", "This month"],
];

export function EventPeriodFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const current = searchParams.get("when") || "";
  const price = searchParams.get("price") || "";
  const from = searchParams.get("from") || "";
  const to = searchParams.get("to") || "";
  const update = (changes) => {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    router.push(params.size ? `${pathname}?${params}` : pathname);
  };
  const selectClass = "min-h-10 rounded-lg border border-white/[0.1] bg-forest-900 px-3 text-xs text-slate-200";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor="events-when">Date</label>
      <select id="events-when" className={selectClass} value={current} onChange={(e) => update({ when: e.target.value })}>
        {periods.map(([value, label]) => <option key={value || "all"} value={value}>{label}</option>)}
      </select>
      <label className="sr-only" htmlFor="events-price">Entry price</label>
      <select id="events-price" className={selectClass} value={price} onChange={(e) => update({ price: e.target.value })}>
        <option value="">Any price</option>
        <option value="free">Free events</option>
        <option value="paid">Paid events</option>
      </select>
      <label className="flex min-h-10 items-center gap-2 rounded-lg border border-white/[0.1] bg-forest-900 px-2.5 text-[11px] text-slate-400">From
        <input aria-label="Events from date" type="date" value={from} onChange={(e) => update({ from: e.target.value })} className="max-w-32 bg-transparent text-xs text-slate-200" />
      </label>
      <label className="flex min-h-10 items-center gap-2 rounded-lg border border-white/[0.1] bg-forest-900 px-2.5 text-[11px] text-slate-400">To
        <input aria-label="Events to date" type="date" value={to} onChange={(e) => update({ to: e.target.value })} className="max-w-32 bg-transparent text-xs text-slate-200" />
      </label>
      {(current || price || from || to) && (
        <button type="button" onClick={() => update({ when: "", price: "", from: "", to: "" })} className="min-h-10 px-2 text-xs font-semibold text-brand-300 hover:text-white">
          Clear date filters
        </button>
      )}
    </div>
  );
}
