"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  AD_STATUS_META,
  DEFAULT_AD_SETTINGS,
  computeEffectiveAdStatus,
} from "@/lib/constants/advertising";
import { SponsoredAdCard } from "@/components/ads/SponsoredAdCard";
import { INPUT_CLASS, formatNaira } from "@/lib/utils/format";
import {
  AlertIcon,
  ArrowLeftIcon,
  CheckCircleIcon,
  CloseIcon,
  ShieldIcon,
} from "@/components/ui/Icons";

async function getBearerToken() {
  const supabase = getSupabaseBrowserClient();
  const { data } = (await supabase?.auth.getSession()) || {};
  return data?.session?.access_token || "";
}

export function AdminAdsManager({ inAdminPortal = false, canEditPricing = true }) {
  const { showToast } = useAuthGate();
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [campaigns, setCampaigns] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_AD_SETTINGS);
  const [filter, setFilter] = useState("live");
  const [busyId, setBusyId] = useState("");
  const [rejectingAd, setRejectingAd] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [previewAd, setPreviewAd] = useState(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    const token = await getBearerToken();
    try {
      const [adsRes, cfgRes] = await Promise.all([
        fetch("/api/admin/ads", {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }),
        fetch("/api/admin/ads/settings"),
      ]);

      const adsJson = await adsRes.json().catch(() => ({}));
      const cfgJson = await cfgRes.json().catch(() => ({}));

      setIsAdmin(Boolean(adsJson?.isAdmin));
      setCampaigns(Array.isArray(adsJson?.campaigns) ? adsJson.campaigns : []);
      if (cfgJson?.settings) setSettings(cfgJson.settings);
      if (!adsRes.ok && adsJson?.error) {
        setErrorMsg(adsJson.error);
      }
    } catch {
      setErrorMsg("Could not load admin advertising controls.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleModeration = async (adId, action, reason = "") => {
    setBusyId(adId);
    setErrorMsg("");
    const token = await getBearerToken();
    try {
      const res = await fetch("/api/admin/ads", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ adId, action, rejectionReason: reason }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(json.error || "Moderation action failed.");
        return;
      }
      showToast(`Campaign updated (${action}).`);
      setRejectingAd(null);
      setRejectionReason("");
      await loadAll();
    } catch {
      setErrorMsg("Network error performing moderation action.");
    } finally {
      setBusyId("");
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    setErrorMsg("");
    const token = await getBearerToken();
    try {
      const res = await fetch("/api/admin/ads/settings", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(settings),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(json.error || "Could not update pricing settings.");
        return;
      }
      if (json.settings) setSettings(json.settings);
      showToast("Central advertising prices & rules saved.");
    } catch {
      setErrorMsg("Network error saving pricing settings.");
    } finally {
      setSavingSettings(false);
    }
  };

  if (loading) {
    return (
      <div
        className={
          inAdminPortal
            ? "rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-600 shadow-xs"
            : "surface-panel p-8 text-center text-xs text-slate-400"
        }
      >
        Verifying administrator permissions…
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div
        className={
          inAdminPortal
            ? "space-y-3 rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-xs"
            : "surface-panel space-y-3 border-rose-500/25 p-6 text-center"
        }
      >
        <div
          className={
            inAdminPortal
              ? "mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600"
              : "mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-300"
          }
        >
          <ShieldIcon className="h-5 w-5" />
        </div>
        <h1 className={inAdminPortal ? "text-lg font-bold text-slate-900" : "text-lg font-bold text-white"}>
          Administrator Access Required
        </h1>
        <p className={inAdminPortal ? "mx-auto max-w-md text-xs leading-relaxed text-slate-600" : "mx-auto max-w-md text-xs leading-relaxed text-slate-400"}>
          Only designated MOUAU Connect administrators can review submitted campaigns or adjust advertising rates. Advertisers cannot approve their own campaigns.
        </p>
        <Link
          href="/dashboard/advertise"
          className={
            inAdminPortal
              ? "inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              : "btn-secondary inline-flex"
          }
        >
          Back to Advertiser Dashboard
        </Link>
      </div>
    );
  }

  const filteredCampaigns = campaigns.filter((c) => {
    const st = computeEffectiveAdStatus(c);
    if (filter === "all") return true;
    if (filter === "live") return st === "active" || st === "approved";
    return st === filter;
  });

  const portalInputClass =
    "w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 placeholder-slate-400 outline-none transition focus:border-[#1D9D21] focus:bg-white disabled:cursor-not-allowed disabled:opacity-60";
  const activeInputClass = inAdminPortal ? portalInputClass : INPUT_CLASS;

  return (
    <div className="space-y-5 sm:space-y-6">
      {!inAdminPortal && (
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/dashboard/advertise"
            aria-label="Back to Advertiser Dashboard"
            className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-white/[0.12] bg-forest-900/90 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-brand-500/40 hover:text-white"
          >
            <ArrowLeftIcon className="h-4 w-4 shrink-0" />
            <span>Back</span>
          </Link>
        </div>
      )}

      <section
        className={
          inAdminPortal
            ? "flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
            : "surface-panel flex flex-wrap items-center justify-between gap-4 border-gold-500/25 p-5 sm:p-6"
        }
      >
        <div className="min-w-0">
          <p
            className={
              inAdminPortal
                ? "text-[11px] font-bold uppercase tracking-[0.12em] text-[#177e1a]"
                : "text-[11px] font-semibold uppercase tracking-[0.12em] text-gold-300"
            }
          >
            Platform Administration
          </p>
          <h1
            className={
              inAdminPortal
                ? "mt-1 text-xl font-bold text-slate-900 sm:text-2xl"
                : "mt-1 text-xl font-bold text-white sm:text-2xl"
            }
          >
            Advertising Moderation &amp; Pricing
          </h1>
          <p className={inAdminPortal ? "mt-1 text-xs text-slate-600" : "mt-1 text-xs text-slate-300"}>
            Review paid adverts before they go live, manage active campaigns, and configure centralized rates.
          </p>
        </div>
        <Link
          href="/dashboard/advertise"
          className={
            inAdminPortal
              ? "inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
              : "btn-secondary text-xs"
          }
        >
          Advertiser View
        </Link>
      </section>

      {errorMsg && (
        <div
          role="alert"
          className={
            inAdminPortal
              ? "flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
              : "flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200"
          }
        >
          <AlertIcon className={inAdminPortal ? "mt-0.5 h-4 w-4 shrink-0 text-rose-600" : "mt-0.5 h-4 w-4 shrink-0 text-rose-300"} />
          <p>{errorMsg}</p>
        </div>
      )}

      {/* Centralized Pricing & Placement Controls */}
      <form
        onSubmit={handleSaveSettings}
        className={
          inAdminPortal
            ? "space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
            : "surface-panel space-y-4 p-5 sm:p-6"
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={inAdminPortal ? "text-sm font-bold text-slate-900 sm:text-base" : "text-sm font-bold text-white sm:text-base"}>
            Centralized Pricing &amp; Duration Rules
          </h2>
          <span className={inAdminPortal ? "text-[11px] font-medium text-slate-500" : "text-[11px] text-slate-400"}>
            Applies across landing &amp; checkout
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className={inAdminPortal ? "mb-1 block text-xs font-semibold text-slate-700" : "mb-1 block text-xs font-medium text-slate-300"}>
              Unified Advert Price / 24h (₦)
            </label>
            <input
              type="number"
              min={100}
              disabled={!canEditPricing}
              value={settings.standard_daily_price_ngn}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  standard_daily_price_ngn: Number(e.target.value),
                  fullscreen_daily_price_ngn: Number(e.target.value),
                }))
              }
              className={activeInputClass}
            />
          </div>

          <div>
            <label className={inAdminPortal ? "mb-1 block text-xs font-semibold text-slate-700" : "mb-1 block text-xs font-medium text-slate-300"}>
              Launch Frequency Cap (Hours)
            </label>
            <input
              type="number"
              min={1}
              max={168}
              disabled={!canEditPricing}
              value={settings.launch_frequency_hours}
              onChange={(e) =>
                setSettings((s) => ({ ...s, launch_frequency_hours: Number(e.target.value) }))
              }
              className={activeInputClass}
            />
          </div>

          <div>
            <label className={inAdminPortal ? "mb-1 block text-xs font-semibold text-slate-700" : "mb-1 block text-xs font-medium text-slate-300"}>
              Min Duration (Days)
            </label>
            <input
              type="number"
              min={1}
              max={30}
              disabled={!canEditPricing}
              value={settings.min_duration_days}
              onChange={(e) =>
                setSettings((s) => ({ ...s, min_duration_days: Number(e.target.value) }))
              }
              className={activeInputClass}
            />
          </div>

          <div>
            <label className={inAdminPortal ? "mb-1 block text-xs font-semibold text-slate-700" : "mb-1 block text-xs font-medium text-slate-300"}>
              Max Duration (Days)
            </label>
            <input
              type="number"
              min={1}
              max={90}
              disabled={!canEditPricing}
              value={settings.max_duration_days}
              onChange={(e) =>
                setSettings((s) => ({ ...s, max_duration_days: Number(e.target.value) }))
              }
              className={activeInputClass}
            />
          </div>

          <div>
            <label className={inAdminPortal ? "mb-1 block text-xs font-semibold text-slate-700" : "mb-1 block text-xs font-medium text-slate-300"}>
              Skip Ad Countdown (Seconds)
            </label>
            <input
              type="number"
              min={3}
              max={25}
              disabled={!canEditPricing}
              value={settings.launch_countdown_seconds}
              onChange={(e) =>
                setSettings((s) => ({ ...s, launch_countdown_seconds: Number(e.target.value) }))
              }
              className={activeInputClass}
            />
          </div>
        </div>

        <div className={inAdminPortal ? "flex flex-wrap items-center gap-4 pt-1 text-xs font-medium text-slate-700" : "flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-200"}>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              disabled={!canEditPricing}
              checked={settings.standard_enabled}
              onChange={(e) => setSettings((s) => ({ ...s, standard_enabled: e.target.checked }))}
              className={inAdminPortal ? "accent-[#1D9D21]" : "accent-brand-500"}
            />
            <span>Enable Standard Sponsored Placements</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              disabled={!canEditPricing}
              checked={settings.fullscreen_enabled}
              onChange={(e) => setSettings((s) => ({ ...s, fullscreen_enabled: e.target.checked }))}
              className={inAdminPortal ? "accent-[#1D9D21]" : "accent-brand-500"}
            />
            <span>Enable Full-Screen Launch Placements</span>
          </label>
        </div>

        {canEditPricing && (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className={
                inAdminPortal
                  ? "inline-flex items-center gap-1.5 rounded-xl bg-[#1D9D21] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#177e1a] disabled:opacity-50"
                  : "btn-primary text-xs"
              }
            >
              <CheckCircleIcon className="h-3.5 w-3.5" />
              <span>{savingSettings ? "Saving…" : "Save Pricing & Rules"}</span>
            </button>
          </div>
        )}
      </form>

      {/* Moderation Queue */}
      <div className="space-y-4">
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
          {[
            { key: "live", label: "Approved / Active" },
            { key: "paused", label: "Paused" },
            { key: "rejected", label: "Rejected" },
            { key: "all", label: `All (${campaigns.length})` },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                filter === tab.key
                  ? inAdminPortal
                    ? "border-[#1D9D21] bg-[#1D9D21] text-white"
                    : "border-brand-500 bg-brand-600/20 text-brand-200"
                  : inAdminPortal
                  ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  : "border-white/10 bg-forest-900 text-slate-300 hover:border-white/25"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {filteredCampaigns.length === 0 ? (
          <div
            className={
              inAdminPortal
                ? "rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 shadow-xs"
                : "surface-panel p-8 text-center text-xs text-slate-400"
            }
          >
            No campaigns match this moderation filter.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredCampaigns.map((camp) => {
              const st = computeEffectiveAdStatus(camp);
              const meta = AD_STATUS_META[st] || AD_STATUS_META.draft;
              return (
                <article
                  key={camp.id}
                  className={
                    inAdminPortal
                      ? "rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
                      : "surface-panel p-4 sm:p-5"
                  }
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                      {camp.image_url && (
                        <img
                          src={camp.image_url}
                          alt={camp.title}
                          className={
                            inAdminPortal
                              ? "h-16 w-20 shrink-0 rounded-lg border border-slate-200 object-cover"
                              : "h-16 w-20 shrink-0 rounded-lg border border-white/10 object-cover"
                          }
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${meta.tone}`}>
                            {meta.label}
                          </span>
                          <span
                            className={
                              inAdminPortal
                                ? "rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-700"
                                : "rounded border border-white/10 px-2 py-0.5 text-[10px] text-slate-300"
                            }
                          >
                            {camp.format === "fullscreen" ? "Full-Screen Launch" : "Standard"}
                          </span>
                          <span className={inAdminPortal ? "text-[11px] font-semibold text-amber-700" : "text-[11px] font-semibold text-gold-300"}>
                            {formatNaira(camp.amount_ngn || 0)} · {camp.duration_days}d
                          </span>
                        </div>
                        <h3 className={inAdminPortal ? "mt-1.5 break-words text-sm font-bold text-slate-900" : "mt-1.5 break-words text-sm font-bold text-white"}>
                          {camp.title}
                        </h3>
                        <p className={inAdminPortal ? "text-xs text-slate-600" : "text-xs text-slate-300"}>
                          Advertiser: {camp.advertiser_name} · Contact: {camp.contact_info}
                        </p>
                        {camp.destination_url && (
                          <p className={inAdminPortal ? "truncate text-[11px] text-[#177e1a]" : "truncate text-[11px] text-brand-300"}>
                            Destination: {camp.destination_url}
                          </p>
                        )}
                        <p className={inAdminPortal ? "mt-1 text-[11px] text-slate-500" : "mt-1 text-[11px] text-slate-400"}>
                          Payment: {camp.payment_reference ? `Verified (${camp.payment_reference})` : "Unpaid"} · Impressions: {camp.impressions_count} · Clicks: {camp.clicks_count}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewAd(camp)}
                        className={
                          inAdminPortal
                            ? "rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                            : "btn-secondary px-3 py-1.5 text-xs"
                        }
                      >
                        Inspect
                      </button>

                      {camp.payment_reference && ["pending_review", "paid", "rejected"].includes(st) && (
                        <button
                          type="button"
                          disabled={busyId === camp.id}
                          onClick={() => handleModeration(camp.id, "approve")}
                          className={
                            inAdminPortal
                              ? "rounded-xl bg-[#1D9D21] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#177e1a] disabled:opacity-50"
                              : "btn-primary px-3 py-1.5 text-xs"
                          }
                        >
                          Approve
                        </button>
                      )}

                      {["pending_review", "paid", "active", "approved"].includes(st) && (
                        <button
                          type="button"
                          disabled={busyId === camp.id}
                          onClick={() => {
                            setRejectingAd(camp);
                            setRejectionReason("");
                          }}
                          className={
                            inAdminPortal
                              ? "rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-600 hover:text-white disabled:opacity-50"
                              : "btn-danger px-3 py-1.5 text-xs"
                          }
                        >
                          Reject
                        </button>
                      )}

                      {["active", "approved"].includes(st) && (
                        <button
                          type="button"
                          disabled={busyId === camp.id}
                          onClick={() => handleModeration(camp.id, "pause")}
                          className={
                            inAdminPortal
                              ? "rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                              : "btn-secondary px-3 py-1.5 text-xs"
                          }
                        >
                          Pause
                        </button>
                      )}

                      {st === "paused" && (
                        <button
                          type="button"
                          disabled={busyId === camp.id}
                          onClick={() => handleModeration(camp.id, "resume")}
                          className={
                            inAdminPortal
                              ? "rounded-xl bg-[#1D9D21] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#177e1a] disabled:opacity-50"
                              : "btn-primary px-3 py-1.5 text-xs"
                          }
                        >
                          Resume
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Reject Reason Modal */}
      {rejectingAd && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setRejectingAd(null)}
          className={
            inAdminPortal
              ? "fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4 backdrop-blur-xs"
              : "fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-forest-950/85 p-4 backdrop-blur-sm"
          }
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={
              inAdminPortal
                ? "w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
                : "w-full max-w-md space-y-4 rounded-2xl border border-white/15 bg-forest-900 p-5 shadow-2xl"
            }
          >
            <h2 className={inAdminPortal ? "text-base font-bold text-slate-900" : "text-base font-bold text-white"}>
              Reject Campaign
            </h2>
            <p className={inAdminPortal ? "text-xs text-slate-600" : "text-xs text-slate-300"}>
              Provide a clear moderation reason for <strong>{rejectingAd.title}</strong>:
            </p>
            <textarea
              rows={3}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="e.g. Misleading investment claim / Broken link / Prohibited item…"
              className={activeInputClass}
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRejectingAd(null)}
                className={
                  inAdminPortal
                    ? "flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    : "btn-secondary flex-1"
                }
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === rejectingAd.id || rejectionReason.trim().length < 5}
                onClick={() => handleModeration(rejectingAd.id, "reject", rejectionReason)}
                className={
                  inAdminPortal
                    ? "flex-1 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                    : "btn-danger flex-1 font-semibold"
                }
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Creative Inspection Modal */}
      {previewAd && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewAd(null)}
          className={
            inAdminPortal
              ? "fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4 backdrop-blur-xs"
              : "fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-forest-950/85 p-4 backdrop-blur-sm"
          }
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={
              inAdminPortal
                ? "max-h-[90dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
                : "max-h-[90dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-white/15 bg-forest-900 p-5 shadow-2xl"
            }
          >
            <div className="flex items-center justify-between">
              <p className={inAdminPortal ? "text-sm font-bold text-slate-900" : "text-sm font-bold text-white"}>
                Inspect Campaign Creative
              </p>
              <button
                type="button"
                onClick={() => setPreviewAd(null)}
                className={
                  inAdminPortal
                    ? "rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                    : "rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                }
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
            <SponsoredAdCard ad={previewAd} preview />
            {Array.isArray(previewAd.supporting_images) && previewAd.supporting_images.length > 0 && (
              <div>
                <p className={inAdminPortal ? "mb-2 text-xs font-semibold text-slate-700" : "mb-2 text-xs font-semibold text-slate-300"}>
                  Supporting Images
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {previewAd.supporting_images.map((url) => (
                    <img
                      key={url}
                      src={url}
                      alt="Supporting creative"
                      className={
                        inAdminPortal
                          ? "h-24 w-full rounded-lg border border-slate-200 object-cover"
                          : "h-24 w-full rounded-lg border border-white/10 object-cover"
                      }
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
