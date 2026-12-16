"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  AD_STATUS_META,
  DEFAULT_AD_SETTINGS,
  computeEffectiveAdStatus,
} from "@/lib/constants/advertising";
import {
  deleteDraftAdCampaign,
  fetchAdSettingsClient,
  fetchMyAdCampaigns,
  startAdCampaignCheckout,
  toggleAdvertiserPause,
} from "@/lib/data/adsClient";
import { CampaignCreatorWizard } from "@/components/ads/CampaignCreatorWizard";
import { SponsoredAdCard } from "@/components/ads/SponsoredAdCard";
import { formatNaira } from "@/lib/utils/format";
import {
  ArrowLeftIcon,
  CloseIcon,
  MegaphoneIcon,
  PlusIcon,
  ShieldIcon,
} from "@/components/ui/Icons";

export function AdvertiserDashboard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, profile, showToast } = useAuthGate();

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push("/advertise");
  };

  const [settings, setSettings] = useState(DEFAULT_AD_SETTINGS);
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [wizardOpen, setWizardOpen] = useState(searchParams.get("create") === "1");
  const [editingCampaign, setEditingCampaign] = useState(null);
  const [previewCampaign, setPreviewCampaign] = useState(null);
  const [busyId, setBusyId] = useState("");

  const loadData = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    const [cfg, rows] = await Promise.all([
      fetchAdSettingsClient(),
      fetchMyAdCampaigns(user.id),
    ]);
    setSettings(cfg);
    setCampaigns(rows);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleResumePayment = async (campaign) => {
    setBusyId(campaign.id);
    const res = await startAdCampaignCheckout({
      userId: user?.id,
      email: user?.email,
      campaign,
    });
    setBusyId("");
    if (res.ok) {
      showToast("Payment verified! Your campaign is now Pending Review.");
      await loadData();
    } else if (!res.cancelled) {
      showToast(res.error || "Payment verification failed.");
    }
  };

  const handleTogglePause = async (campaign) => {
    const nextStatus = campaign.status === "paused" ? "active" : "paused";
    setBusyId(campaign.id);
    const res = await toggleAdvertiserPause(campaign.id, user?.id, nextStatus);
    setBusyId("");
    if (res.ok) {
      showToast(nextStatus === "paused" ? "Campaign paused." : "Campaign resumed.");
      await loadData();
    } else {
      showToast(res.error || "Could not update campaign status.");
    }
  };

  const handleDeleteDraft = async (campaign) => {
    setBusyId(campaign.id);
    const res = await deleteDraftAdCampaign(campaign.id, user?.id);
    setBusyId("");
    if (res.ok) {
      showToast("Draft campaign deleted.");
      await loadData();
    } else {
      showToast(res.error || "Could not delete campaign.");
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Go back"
          className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-white/[0.12] bg-forest-900/90 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-brand-500/40 hover:text-white"
        >
          <ArrowLeftIcon className="h-4 w-4 shrink-0" />
          <span>Back</span>
        </button>
      </div>

      {/* Header */}
      <section className="surface-panel flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gold-300">
            Advertiser Manager
          </p>
          <h1 className="mt-1 text-xl font-bold text-white sm:text-2xl">
            Your Advertising Campaigns
          </h1>
          <p className="mt-1 text-xs text-slate-300">
            Sponsored Feeds + Full-Screen Launch included from{" "}
            {formatNaira(settings.standard_daily_price_ngn)}/24h.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {profile?.is_admin && (
            <Link
              href="/dashboard/admin/ads"
              className="inline-flex items-center gap-1.5 rounded-lg border border-gold-500/35 bg-gold-500/15 px-3 py-2 text-xs font-semibold text-gold-200 hover:bg-gold-500/25"
            >
              <ShieldIcon className="h-3.5 w-3.5" />
              <span>Admin Moderation</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => {
              setEditingCampaign(null);
              setWizardOpen(true);
            }}
            className="btn-primary px-4 py-2 text-xs"
          >
            <PlusIcon className="h-3.5 w-3.5" />
            <span>Create Advert</span>
          </button>
        </div>
      </section>

      {wizardOpen && (
        <CampaignCreatorWizard
          user={user}
          profile={profile}
          settings={settings}
          initialCampaign={editingCampaign}
          onCancel={() => {
            setWizardOpen(false);
            setEditingCampaign(null);
          }}
          onSaved={async (_campaign, opts) => {
            if (opts?.paid) {
              showToast("Payment verified! Campaign submitted for admin review.");
            }
            if (!opts?.keepOpen) {
              setWizardOpen(false);
              setEditingCampaign(null);
            }
            await loadData();
          }}
        />
      )}

      {/* Campaign List */}
      {loading ? (
        <div className="surface-panel p-8 text-center text-xs text-slate-400">
          Loading your campaigns…
        </div>
      ) : campaigns.length === 0 ? (
        <div className="surface-panel space-y-3 p-8 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-gold-500/30 bg-gold-500/10 text-gold-300">
            <MegaphoneIcon className="h-5 w-5" />
          </div>
          <h2 className="text-base font-bold text-white">No campaigns created yet</h2>
          <p className="mx-auto max-w-md text-xs leading-relaxed text-slate-400">
            Create your first sponsored promotion for as low as {formatNaira(settings.standard_daily_price_ngn)} per 24 hours, preview it live, and reach the MOUAU community after approval.
          </p>
          {!wizardOpen && (
            <button
              type="button"
              onClick={() => setWizardOpen(true)}
              className="btn-primary mt-2"
            >
              Create Your First Advert
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {campaigns.map((camp) => {
            const effectiveStatus = computeEffectiveAdStatus(camp);
            const meta = AD_STATUS_META[effectiveStatus] || AD_STATUS_META.draft;
            const canEdit = ["draft", "pending_payment", "rejected"].includes(effectiveStatus);
            const canPay = !camp.payment_reference && ["draft", "pending_payment"].includes(effectiveStatus);
            const canTogglePause =
              Boolean(camp.payment_reference) &&
              ["active", "paused"].includes(effectiveStatus);
            const canDelete = !camp.payment_reference && ["draft", "pending_payment"].includes(effectiveStatus);

            return (
              <article
                key={camp.id}
                className="surface-panel overflow-hidden p-4 sm:p-5"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    {camp.image_url && (
                      <img
                        src={camp.image_url}
                        alt={camp.title}
                        className="h-16 w-20 shrink-0 rounded-lg border border-white/10 object-cover"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${meta.tone}`}
                        >
                          {meta.label}
                        </span>
                        <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-slate-300">
                          {camp.format === "fullscreen"
                            ? "Full-Screen Launch"
                            : Array.isArray(camp.placements) && camp.placements.includes("launch")
                            ? "Feeds + Launch"
                            : "Sponsored Feeds"}
                        </span>
                        <span className="text-[11px] font-semibold text-gold-300">
                          {formatNaira(camp.amount_ngn || 0)} · {camp.duration_days}d
                        </span>
                      </div>
                      <h3 className="mt-1.5 break-words text-sm font-bold text-white sm:text-base">
                        {camp.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {camp.advertiser_name} · {camp.category}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {camp.payment_reference
                          ? `Paid (Ref: ${camp.payment_reference})`
                          : "Payment not completed yet"}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        Schedule:{" "}
                        {new Date(camp.starts_at).toLocaleDateString("en-NG", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}{" "}
                        →{" "}
                        {new Date(camp.expires_at).toLocaleDateString("en-NG", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </p>
                      {effectiveStatus === "pending_review" && (
                        <p className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                          Payment verified — awaiting admin approval at <span className="font-semibold">/dashboard/admin/ads</span> before appearing to other users.
                        </p>
                      )}
                      {camp.rejection_reason && (
                        <p className="mt-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-200">
                          Rejection reason: {camp.rejection_reason}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Genuine Tracked Metrics */}
                  <div className="grid grid-cols-2 gap-2 shrink-0 sm:w-44">
                    <div className="rounded-xl border border-white/[0.08] bg-forest-950/70 p-2.5 text-center">
                      <p className="text-sm font-bold tabular-nums text-white">
                        {Number(camp.impressions_count || 0).toLocaleString()}
                      </p>
                      <p className="text-[10px] text-slate-400">Impressions</p>
                    </div>
                    <div className="rounded-xl border border-white/[0.08] bg-forest-950/70 p-2.5 text-center">
                      <p className="text-sm font-bold tabular-nums text-white">
                        {Number(camp.clicks_count || 0).toLocaleString()}
                      </p>
                      <p className="text-[10px] text-slate-400">Clicks</p>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-3">
                  <button
                    type="button"
                    onClick={() => setPreviewCampaign(camp)}
                    className="btn-secondary px-3 py-1.5 text-xs"
                  >
                    Preview
                  </button>

                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCampaign(camp);
                        setWizardOpen(true);
                      }}
                      className="btn-secondary px-3 py-1.5 text-xs"
                    >
                      Edit
                    </button>
                  )}

                  {canPay && (
                    <button
                      type="button"
                      disabled={busyId === camp.id}
                      onClick={() => handleResumePayment(camp)}
                      className="rounded-lg bg-gold-500 px-3.5 py-1.5 text-xs font-bold text-forest-950 transition hover:bg-gold-400 disabled:opacity-50"
                    >
                      {busyId === camp.id ? "Opening Paystack…" : `Pay ${formatNaira(camp.amount_ngn)}`}
                    </button>
                  )}

                  {canTogglePause && (
                    <button
                      type="button"
                      disabled={busyId === camp.id}
                      onClick={() => handleTogglePause(camp)}
                      className="btn-secondary px-3 py-1.5 text-xs"
                    >
                      {camp.status === "paused" ? "Resume" : "Pause"}
                    </button>
                  )}

                  {canDelete && (
                    <button
                      type="button"
                      disabled={busyId === camp.id}
                      onClick={() => handleDeleteDraft(camp)}
                      className="btn-danger px-3 py-1.5 text-xs"
                    >
                      Delete Draft
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Preview Modal */}
      {previewCampaign && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewCampaign(null)}
          className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-forest-950/85 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-3 rounded-2xl border border-white/15 bg-forest-900 p-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-white">Campaign Preview</p>
              <button
                type="button"
                onClick={() => setPreviewCampaign(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
            <SponsoredAdCard ad={previewCampaign} preview />
          </div>
        </div>
      )}
    </div>
  );
}
