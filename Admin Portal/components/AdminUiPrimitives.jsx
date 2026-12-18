"use client";

import { useCallback, useEffect, useState } from "react";
import { useAdminPortal } from "@admin/components/AdminAuthGate";
import { AlertIcon } from "@/components/ui/Icons";

const ADMIN_API_CACHE = new Map();

export function clearAdminApiCache() {
  ADMIN_API_CACHE.clear();
}

export function useAdminApi(url) {
  const { accessToken } = useAdminPortal();
  const cachedEntry = url ? ADMIN_API_CACHE.get(url) : null;
  const [data, setData] = useState(cachedEntry || null);
  const [loading, setLoading] = useState(!cachedEntry);
  const [error, setError] = useState("");

  const reload = useCallback(
    async (overrideUrl = null, { silent = false } = {}) => {
      if (!accessToken) return;
      const targetUrl = overrideUrl || url;
      const hasCached = Boolean(targetUrl && ADMIN_API_CACHE.has(targetUrl));
      if (!silent && !hasCached) setLoading(true);
      setError("");
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timeoutId = controller ? setTimeout(() => controller.abort(), 12000) : null;
      try {
        const res = await fetch(targetUrl, {
          headers: { Authorization: `Bearer ${accessToken}` },
          cache: "no-store",
          ...(controller ? { signal: controller.signal } : {}),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (!hasCached) setError(json?.error || "Failed to load data.");
        } else {
          if (targetUrl) ADMIN_API_CACHE.set(targetUrl, json);
          setData(json);
        }
      } catch {
        if (!hasCached) {
          setError("Network error while communicating with Admin Portal server.");
        }
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
        setLoading(false);
      }
    },
    [accessToken, url]
  );

  useEffect(() => {
    const cached = url ? ADMIN_API_CACHE.get(url) : null;
    if (cached) {
      setData(cached);
      setLoading(false);
      reload(null, { silent: true });
    } else {
      reload();
    }
  }, [reload, url]);

  const mutate = useCallback(
    async (endpoint, { method = "PATCH", body = {} } = {}) => {
      const res = await fetch(endpoint, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: json?.error || "Action failed.", data: json };
      }
      return { ok: true, error: null, data: json };
    },
    [accessToken]
  );

  return { data, loading, error, reload, mutate, setData };
}

export function AdminSectionHeader({ eyebrow, title, description, actions = null }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#177e1a]">
            {eyebrow}
          </p>
        )}
        <h1 className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">{title}</h1>
        {description && (
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function AdminStatusBadge({ status }) {
  const s = String(status || "unknown").toLowerCase();
  let cls = "border-slate-200 bg-slate-100 text-slate-700";
  if (["active", "approved", "published", "resolved", "success", "verified", "healthy"].includes(s)) {
    cls = "border-emerald-200 bg-emerald-50 text-emerald-800";
  } else if (["pending", "under_review", "info_requested", "paused", "elevated"].includes(s)) {
    cls = "border-amber-200 bg-amber-50 text-amber-800";
  } else if (["suspended", "escalated", "high", "warning", "archived"].includes(s)) {
    cls = "border-orange-200 bg-orange-50 text-orange-800";
  } else if (["banned", "rejected", "removed", "deleted", "critical", "failed", "cancelled"].includes(s)) {
    cls = "border-rose-200 bg-rose-50 text-rose-800";
  }
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${cls}`}>
      {s.replace(/_/g, " ")}
    </span>
  );
}

export function AdminLoadingSkeleton({ rows = 4 }) {
  return (
    <div className="space-y-3">
      <div className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />
        ))}
      </div>
    </div>
  );
}

export function AdminErrorCard({ error, onRetry }) {
  return (
    <div className="rounded-2xl border border-rose-200 bg-white p-6 text-center">
      <AlertIcon className="mx-auto h-8 w-8 text-rose-600" />
      <p className="mt-2 text-sm font-bold text-slate-900">{error}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-xl bg-[#1D9D21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#177e1a]"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function AdminEmptyState({ title, description }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center">
      <p className="text-sm font-semibold text-slate-800">{title}</p>
      {description && <p className="mt-1 text-xs text-slate-500">{description}</p>}
    </div>
  );
}
