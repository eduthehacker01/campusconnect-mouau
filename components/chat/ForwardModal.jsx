"use client";

import { useMemo, useState } from "react";
import { initials } from "@/lib/utils/format";
import { normalizeUsername } from "@/lib/utils/auth";
import { CloseIcon, SearchIcon } from "@/components/ui/Icons";

export function ForwardModal({
  items = [],
  targets = [],
  allowCustomUsername = false,
  accent = "brand",
  onClose,
  onConfirm,
}) {
  const [query, setQuery] = useState("");
  const [selectedKeys, setSelectedKeys] = useState(() => new Set());
  const [customTargets, setCustomTargets] = useState([]);
  const [sending, setSending] = useState(false);

  const allTargets = useMemo(() => {
    const map = new Map();
    for (const t of [...targets, ...customTargets]) {
      const key = String(t.key || t.id || t.username || "").toLowerCase();
      if (key && !map.has(key)) map.set(key, { ...t, key });
    }
    return Array.from(map.values());
  }, [targets, customTargets]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allTargets;
    return allTargets.filter(
      (t) =>
        (t.name || "").toLowerCase().includes(q) ||
        (t.username || "").toLowerCase().includes(q)
    );
  }, [allTargets, query]);

  const toggleKey = (key) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleAddCustom = () => {
    const clean = normalizeUsername(query);
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!allTargets.some((t) => t.key === key)) {
      setCustomTargets((prev) => [
        ...prev,
        {
          key,
          username: clean,
          name: `@${clean}`,
          avatar_url: null,
        },
      ]);
    }
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
    setQuery("");
  };

  const handleConfirm = async () => {
    const chosen = allTargets.filter((t) => selectedKeys.has(t.key));
    if (chosen.length === 0 || sending) return;
    setSending(true);
    try {
      await onConfirm?.(chosen);
    } finally {
      setSending(false);
    }
  };

  const count = items.length;
  const isRose = accent === "rose";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Forward messages"
      onClick={onClose}
      className="fixed inset-0 z-[95] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-white/[0.12] bg-forest-900 shadow-2xl sm:rounded-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Forward {count > 1 ? `${count} messages` : "message"}
            </h3>
            <p className="text-[11px] text-slate-400">
              Select one or more recipients
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close forward modal"
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition hover:bg-white/[0.08] hover:text-white"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Search */}
        <div className="border-b border-white/[0.08] px-4 py-2.5">
          <div className="relative flex items-center gap-2">
            <SearchIcon className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                allowCustomUsername
                  ? "Search chats or type @username..."
                  : "Search matches..."
              }
              className="w-full rounded-xl border border-white/[0.1] bg-forest-950 py-2 pl-8 pr-3 text-xs text-white placeholder-slate-400 focus:border-brand-400 focus:outline-none"
            />
            {allowCustomUsername && normalizeUsername(query).length >= 3 && (
              <button
                type="button"
                onClick={handleAddCustom}
                className="shrink-0 rounded-xl bg-brand-600 px-2.5 py-2 text-[11px] font-semibold text-white hover:bg-brand-700"
              >
                + Add
              </button>
            )}
          </div>
        </div>

        {/* Recipients List */}
        <div className="min-h-[180px] flex-1 overflow-y-auto divide-y divide-white/[0.05]">
          {filtered.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-slate-400">
              {allowCustomUsername
                ? "No matching chats. Type a username and click + Add."
                : "No matches found."}
            </p>
          ) : (
            filtered.map((t) => {
              const checked = selectedKeys.has(t.key);
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => toggleKey(t.key)}
                  className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition ${
                    checked ? "bg-white/[0.07]" : "hover:bg-white/[0.04]"
                  }`}
                >
                  {t.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={t.avatar_url}
                      alt={t.name}
                      className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-white/15"
                    />
                  ) : (
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        isRose
                          ? "bg-rose-500/20 text-rose-200"
                          : "bg-brand-600/25 text-brand-200"
                      }`}
                    >
                      {initials((t.name || "?").replace(/^@/, ""))}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-white">
                      {t.name}
                    </p>
                    {t.username && (
                      <p className="truncate text-[11px] text-slate-400">
                        @{t.username}
                      </p>
                    )}
                  </div>

                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold transition ${
                      checked
                        ? isRose
                          ? "border-rose-400 bg-rose-500 text-white"
                          : "border-brand-400 bg-brand-600 text-white"
                        : "border-white/25 bg-transparent text-transparent"
                    }`}
                  >
                    ✓
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-between gap-3 border-t border-white/[0.08] bg-forest-950/80 px-4 py-3"
          style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
        >
          <span className="text-xs text-slate-400">
            {selectedKeys.size === 0
              ? "No recipient selected"
              : `${selectedKeys.size} recipient${selectedKeys.size > 1 ? "s" : ""}`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-white/[0.06]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={selectedKeys.size === 0 || sending}
              className={`rounded-xl px-4 py-2 text-xs font-semibold text-white shadow transition disabled:opacity-40 ${
                isRose
                  ? "bg-gradient-to-r from-rose-500 to-pink-600 hover:brightness-110"
                  : "bg-brand-600 hover:bg-brand-700"
              }`}
            >
              {sending
                ? "Forwarding…"
                : `Forward${selectedKeys.size > 0 ? ` (${selectedKeys.size})` : ""}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
