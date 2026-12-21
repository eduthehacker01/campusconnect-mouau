"use client";

import { useCallback, useEffect, useState } from "react";
import { useAdminPortal } from "@admin/components/AdminAuthGate";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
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

  const resolveFreshToken = useCallback(async () => {
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: sessionRes } = (await supabase?.auth.getSession()) || {};
      if (sessionRes?.session?.access_token) {
        return sessionRes.session.access_token;
      }
    } catch {}
    return accessToken || "";
  }, [accessToken]);

  const reload = useCallback(
    async (overrideUrl = null, { silent = false } = {}) => {
      const targetUrl = overrideUrl || url;
      if (!targetUrl) return;
      const token = accessToken || (await resolveFreshToken());
      if (!token) return;

      const hasCached = Boolean(ADMIN_API_CACHE.has(targetUrl));
      if (!silent && !hasCached) setLoading(true);
      setError("");

      const attemptFetch = async (bearerToken) => {
        const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timeoutId = controller ? setTimeout(() => controller.abort(), 25000) : null;
        try {
          const res = await fetch(targetUrl, {
            headers: { Authorization: `Bearer ${bearerToken}` },
            cache: "no-store",
            ...(controller ? { signal: controller.signal } : {}),
          });
          const raw = await res.text();
          let json = {};
          try {
            json = raw ? JSON.parse(raw) : {};
          } catch {
            json = {};
          }
          return { ok: res.ok, status: res.status, json };
        } finally {
          if (timeoutId) clearTimeout(timeoutId);
        }
      };

      try {
        let result;
        try {
          result = await attemptFetch(token);
        } catch (firstErr) {
          // One automatic retry after short pause for serverless cold starts or transient drops
          await new Promise((r) => setTimeout(r, 600));
          const latestToken = (await resolveFreshToken()) || token;
          result = await attemptFetch(latestToken);
        }

        // If cached token just expired on client, refresh token once and retry
        if (!result.ok && result.status === 401) {
          const refreshed = await resolveFreshToken();
          if (refreshed && refreshed !== token) {
            result = await attemptFetch(refreshed);
          }
        }

        if (!result.ok) {
          if (!hasCached) {
            setError(result.json?.error || `Server error (${result.status}). Tap Retry.`);
          }
        } else {
          ADMIN_API_CACHE.set(targetUrl, result.json);
          setData(result.json);
        }
      } catch (err) {
        if (!hasCached) {
          setError(
            err?.name === "AbortError"
              ? "Admin Portal server took too long to respond. Tap Retry."
              : "Unable to reach Admin Portal server. Tap Retry."
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [accessToken, resolveFreshToken, url]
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
      const token = (await resolveFreshToken()) || accessToken;
      try {
        const res = await fetch(endpoint, {
          method,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(body),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: json?.error || "Action failed.", data: json };
        }
        return { ok: true, error: null, data: json };
      } catch {
        return { ok: false, error: "Could not reach Admin Portal server.", data: {} };
      }
    },
    [accessToken, resolveFreshToken]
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
