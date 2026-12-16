"use client";

export function ActivityTrendChart({
  title,
  subtitle,
  data = [],
  barColorClass = "bg-[#1D9D21]",
  emptyLabel = "No activity recorded in the last 14 days.",
}) {
  const safeData = Array.isArray(data) ? data : [];
  const total = safeData.reduce((acc, d) => acc + Number(d?.count || 0), 0);
  const maxVal = Math.max(1, ...safeData.map((d) => Number(d?.count || 0)));

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        </div>
        <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold tabular-nums text-slate-700">
          14d Total: {total.toLocaleString()}
        </span>
      </div>

      {total === 0 ? (
        <div className="mt-6 flex h-32 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 text-xs text-slate-500">
          {emptyLabel}
        </div>
      ) : (
        <div className="mt-5">
          <div className="flex h-36 items-end gap-1.5">
            {safeData.map((point) => {
              const count = Number(point?.count || 0);
              const pct = count === 0 ? 4 : Math.max(12, Math.round((count / maxVal) * 100));
              return (
                <div
                  key={point.date}
                  title={`${point.label}: ${count}`}
                  className="group relative flex h-full flex-1 flex-col items-center justify-end"
                >
                  <span className="mb-1 hidden text-[10px] font-semibold tabular-nums text-slate-600 group-hover:block">
                    {count}
                  </span>
                  <div
                    style={{ height: `${pct}%` }}
                    className={`w-full max-w-[26px] rounded-t-md transition-all ${
                      count === 0 ? "bg-slate-200/80" : `${barColorClass} group-hover:opacity-85`
                    }`}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex items-center justify-between text-[10px] font-medium text-slate-400">
            <span>{safeData[0]?.label || ""}</span>
            <span>{safeData[Math.floor(safeData.length / 2)]?.label || ""}</span>
            <span>{safeData[safeData.length - 1]?.label || ""}</span>
          </div>
        </div>
      )}
    </div>
  );
}
