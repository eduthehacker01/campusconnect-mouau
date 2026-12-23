"use client";

import { useState } from "react";
import { LOCATIONS } from "@/lib/constants/locations";
import {
  AD_AUDIENCES,
  AD_CATEGORIES,
  AD_CTA_OPTIONS,
  AD_FORMATS,
  AD_GUIDELINES,
  AD_PLACEMENTS,
  MAX_AD_TOTAL_MEDIA,
  MAX_AD_VIDEO_SECONDS,
  calculateCampaignCostNgn,
  getAdDailyRateNgn,
  isAdVideoUrl,
  sanitizeDestinationUrl,
} from "@/lib/constants/advertising";
import {
  saveAdCampaign,
  startAdCampaignCheckout,
  uploadAdCreative,
  uploadAdVideo,
} from "@/lib/data/adsClient";
import { SponsoredAdCard } from "@/components/ads/SponsoredAdCard";
import { INPUT_CLASS, formatNaira } from "@/lib/utils/format";
import {
  AlertIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  CloseIcon,
  MegaphoneIcon,
  ShieldIcon,
  UploadIcon,
} from "@/components/ui/Icons";

const STEPS = [
  { id: 1, label: "Info" },
  { id: 2, label: "Creatives" },
  { id: 3, label: "Placement" },
  { id: 4, label: "Audience" },
  { id: 5, label: "Schedule" },
  { id: 6, label: "Preview & Pay" },
];

function toLocalDateInputValue(isoOrNow) {
  const d = isoOrNow ? new Date(isoOrNow) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 16);
  const offsetMs = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - offsetMs).toISOString().slice(0, 16);
}

export function CampaignCreatorWizard({
  user,
  profile,
  settings,
  initialCampaign = null,
  onCancel,
  onSaved,
}) {
  const isPaidAlready = Boolean(initialCampaign?.payment_reference);
  const [step, setStep] = useState(1);

  const [title, setTitle] = useState(initialCampaign?.title || "");
  const [advertiserName, setAdvertiserName] = useState(
    initialCampaign?.advertiser_name || profile?.full_name || ""
  );
  const [description, setDescription] = useState(initialCampaign?.description || "");
  const [category, setCategory] = useState(initialCampaign?.category || AD_CATEGORIES[0]);
  const [contactInfo, setContactInfo] = useState(
    initialCampaign?.contact_info || user?.email || ""
  );
  const [destinationUrl, setDestinationUrl] = useState(initialCampaign?.destination_url || "");
  const [ctaLabel, setCtaLabel] = useState(initialCampaign?.cta_label || AD_CTA_OPTIONS[0]);

  const [imageUrl, setImageUrl] = useState(initialCampaign?.image_url || "");
  const [logoUrl, setLogoUrl] = useState(initialCampaign?.logo_url || "");
  const [supportingImages, setSupportingImages] = useState(
    Array.isArray(initialCampaign?.supporting_images)
      ? initialCampaign.supporting_images
      : []
  );
  const [uploadingField, setUploadingField] = useState("");

  const combinedMediaUrls = Array.from(
    new Set([imageUrl, ...supportingImages].filter(Boolean))
  );
  const videoUrls = combinedMediaUrls.filter(isAdVideoUrl);
  const photoUrls = combinedMediaUrls.filter((u) => !isAdVideoUrl(u));
  const totalMediaCount = combinedMediaUrls.length;
  const maxPhotosAllowed = videoUrls.length > 0 ? 2 : MAX_AD_TOTAL_MEDIA;

  const [format, setFormat] = useState("standard");
  const [placements, setPlacements] = useState(() => {
    if (Array.isArray(initialCampaign?.placements) && initialCampaign.placements.length > 0) {
      return initialCampaign.placements;
    }
    if (initialCampaign?.format === "fullscreen") {
      return ["launch"];
    }
    return ["homepage", "marketplace", "food", "services", "events", "explore", "launch"];
  });

  const [targetAudience, setTargetAudience] = useState(
    initialCampaign?.target_audience || AD_AUDIENCES[0]
  );
  const [targetLocations, setTargetLocations] = useState(
    Array.isArray(initialCampaign?.target_locations) &&
      initialCampaign.target_locations.length > 0
      ? initialCampaign.target_locations
      : ["All Locations"]
  );

  const [startsAtLocal, setStartsAtLocal] = useState(() =>
    toLocalDateInputValue(initialCampaign?.starts_at)
  );
  const initialDays = Math.max(
    settings.min_duration_days,
    Math.min(settings.max_duration_days, Number(initialCampaign?.duration_days || 1))
  );
  const [durationDays, setDurationDays] = useState(initialDays);
  const [durationInput, setDurationInput] = useState(String(initialDays));
  const [agreedToTerms, setAgreedToTerms] = useState(
    Boolean(initialCampaign?.agreed_to_terms)
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [infoMsg, setInfoMsg] = useState("");

  const dailyRate = getAdDailyRateNgn(format, settings);
  const totalCostNgn = calculateCampaignCostNgn(format, durationDays, settings);
  const startDateObj = new Date(startsAtLocal || Date.now());
  const safeStartDate = Number.isNaN(startDateObj.getTime()) ? new Date() : startDateObj;
  const expiryDateObj = new Date(safeStartDate.getTime() + durationDays * 86_400_000);

  const togglePlacement = (key) => {
    setPlacements((prev) =>
      prev.includes(key)
        ? prev.length > 1
          ? prev.filter((k) => k !== key)
          : prev
        : [...prev, key]
    );
  };

  const toggleLocation = (loc) => {
    if (loc === "All Locations") {
      setTargetLocations(["All Locations"]);
      return;
    }
    setTargetLocations((prev) => {
      const cleaned = prev.filter((item) => item !== "All Locations");
      const next = cleaned.includes(loc)
        ? cleaned.filter((item) => item !== loc)
        : [...cleaned, loc];
      return next.length > 0 ? next : ["All Locations"];
    });
  };

  const handleUpload = async (file, kind) => {
    if (!file) return;
    setError("");

    if (kind === "supporting") {
      if (totalMediaCount >= MAX_AD_TOTAL_MEDIA) {
        return setError("Maximum of 3 media items (3 photos, or 2 photos + 1 video) reached.");
      }
      if (photoUrls.length >= maxPhotosAllowed) {
        return setError("With a video attached, you can upload at most 2 photos.");
      }
    }

    if (kind === "video") {
      if (videoUrls.length >= 1) {
        return setError("You can attach at most 1 video per advert.");
      }
      if (photoUrls.length >= MAX_AD_TOTAL_MEDIA) {
        return setError("Remove 1 photo first to attach a video (max 2 photos + 1 video).");
      }
    }

    setUploadingField(kind);
    const { url, error: upErr } =
      kind === "video"
        ? await uploadAdVideo(user?.id, file)
        : await uploadAdCreative(user?.id, file, kind);
    setUploadingField("");
    if (upErr || !url) {
      setError(upErr || "Upload failed.");
      return;
    }
    if (kind === "main") setImageUrl(url);
    else if (kind === "logo") setLogoUrl(url);
    else if (kind === "supporting" || kind === "video") {
      setSupportingImages((prev) => [...prev, url].slice(0, MAX_AD_TOTAL_MEDIA));
    }
  };

  const validateCurrentStep = (targetStep = step) => {
    setError("");
    if (targetStep === 1) {
      if (title.trim().length < 3) return "Enter an advert title (at least 3 characters).";
      if (advertiserName.trim().length < 2) return "Enter your business or advertiser name.";
      if (description.trim().length < 10) return "Write a short description (at least 10 characters).";
      if (!contactInfo.trim()) return "Provide phone, WhatsApp, or email contact info.";
      if (destinationUrl.trim() && !sanitizeDestinationUrl(destinationUrl)) {
        return "Destination link must be a valid https:// URL or internal route.";
      }
    }
    if (targetStep === 2) {
      if (!imageUrl) return "Upload a main advertisement image before continuing.";
    }
    if (targetStep === 3) {
      if (placements.length === 0) {
        return "Select at least one placement for your sponsored advert.";
      }
    }
    if (targetStep === 5) {
      const parsedDays = Number(durationInput);
      if (
        !durationInput.trim() ||
        !Number.isFinite(parsedDays) ||
        parsedDays < settings.min_duration_days ||
        parsedDays > settings.max_duration_days
      ) {
        return `Campaign duration must be between ${settings.min_duration_days} and ${settings.max_duration_days} days.`;
      }
    }
    return null;
  };

  const goNext = () => {
    const err = validateCurrentStep(step);
    if (err) {
      setError(err);
      return;
    }
    setStep((s) => Math.min(STEPS.length, s + 1));
  };

  const effectiveFormat =
    placements.length === 1 && placements[0] === "launch" ? "fullscreen" : "standard";

  const buildPreviewCampaign = () => ({
    id: initialCampaign?.id || "preview",
    title: title.trim() || "Your Campaign Title",
    advertiser_name: advertiserName.trim() || "Your Business",
    description: description.trim() || "Campaign description preview.",
    category,
    format: effectiveFormat,
    placements,
    target_locations: targetLocations,
    target_audience: targetAudience,
    cta_label: ctaLabel,
    destination_url: sanitizeDestinationUrl(destinationUrl),
    contact_info: contactInfo.trim(),
    image_url: imageUrl,
    logo_url: logoUrl,
    supporting_images: supportingImages,
  });

  const handleSaveAndMaybePay = async (mode) => {
    setError("");
    setInfoMsg("");
    for (let s = 1; s <= 5; s++) {
      const err = validateCurrentStep(s);
      if (err) {
        setStep(s);
        setError(err);
        return;
      }
    }
    if (!agreedToTerms) {
      setError("Please review and accept the MOUAU Connect Advertising Guidelines.");
      return;
    }

    setSubmitting(true);
    const { campaign, error: saveErr } = await saveAdCampaign({
      campaignId: initialCampaign?.id || null,
      userId: user?.id,
      settings,
      title,
      advertiserName,
      description,
      category,
      format: effectiveFormat,
      placements,
      targetLocations,
      targetAudience,
      ctaLabel,
      destinationUrl,
      contactInfo,
      imageUrl,
      logoUrl,
      supportingImages,
      durationDays,
      startsAt: safeStartDate.toISOString(),
      agreedToTerms,
      status: mode === "draft" ? "draft" : "pending_payment",
    });

    if (saveErr || !campaign) {
      setSubmitting(false);
      setError(saveErr || "Could not save campaign.");
      return;
    }

    if (mode === "draft" || isPaidAlready) {
      setSubmitting(false);
      setInfoMsg(mode === "draft" ? "Campaign saved as draft." : "Campaign changes saved.");
      onSaved?.(campaign);
      return;
    }

    const checkout = await startAdCampaignCheckout({
      userId: user?.id,
      email: user?.email,
      campaign,
    });
    setSubmitting(false);

    if (!checkout.ok) {
      if (checkout.cancelled) {
        setError(
          "Payment window closed before completion. Your campaign is saved as Pending Payment so you can finish anytime."
        );
        onSaved?.(campaign, { keepOpen: true });
      } else {
        setError(checkout.error || "Payment could not be completed.");
      }
      return;
    }

    onSaved?.(checkout.campaign || campaign, { paid: true });
  };

  const previewAd = buildPreviewCampaign();

  return (
    <div
      data-ad-block-interrupt="true"
      className="surface-panel space-y-5 border-brand-500/25 p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-gold-300">
            <MegaphoneIcon className="h-4 w-4 shrink-0" />
            <span>{initialCampaign ? "Edit Campaign" : "Create New Advertising Campaign"}</span>
          </div>
          <h2 className="mt-1 text-lg font-bold text-white sm:text-xl">
            Step {step} of {STEPS.length}: {STEPS[step - 1].label}
          </h2>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="btn-secondary px-3 py-1.5 text-xs"
        >
          Cancel
        </button>
      </div>

      {/* Stepper */}
      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
        {STEPS.map((s) => {
          const active = s.id === step;
          const completed = s.id < step;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                if (s.id <= step || !validateCurrentStep(step)) {
                  setStep(s.id);
                }
              }}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                active
                  ? "border-brand-500 bg-brand-600/20 text-brand-200"
                  : completed
                  ? "border-brand-500/30 bg-brand-600/10 text-brand-300"
                  : "border-white/[0.08] bg-white/[0.02] text-slate-400"
              }`}
            >
              <span className="font-bold">{s.id}.</span>
              <span>{s.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200"
        >
          <AlertIcon className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
          <p className="min-w-0">{error}</p>
        </div>
      )}

      {infoMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-brand-500/35 bg-brand-600/15 p-3 text-xs text-brand-200">
          <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand-400" />
          <p className="min-w-0">{infoMsg}</p>
        </div>
      )}

      {/* STEP 1: Campaign Information */}
      {step === 1 && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Advert Headline / Title *
            </label>
            <input
              type="text"
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Fresh Shawarma & Grilled Fish Delivered to MOUAU Gate"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Business or Advertiser Name *
            </label>
            <input
              type="text"
              maxLength={100}
              value={advertiserName}
              onChange={(e) => setAdvertiserName(e.target.value)}
              placeholder="e.g. Chidi Grill & Kitchen"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Advertising Category *
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={INPUT_CLASS}
            >
              {AD_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Short Description *
            </label>
            <textarea
              rows={3}
              maxLength={600}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what you offer, special prices, opening hours, or key benefits for MOUAU students & residents…"
              className={INPUT_CLASS}
            />
            <p className="mt-1 text-right text-[11px] text-slate-500">
              {description.length}/600
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Contact Information (Phone / WhatsApp / Email) *
            </label>
            <input
              type="text"
              maxLength={120}
              value={contactInfo}
              onChange={(e) => setContactInfo(e.target.value)}
              placeholder="e.g. 0803 123 4567 or WhatsApp link"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Destination Link (Optional Website / Store / WhatsApp URL)
            </label>
            <input
              type="text"
              value={destinationUrl}
              onChange={(e) => setDestinationUrl(e.target.value)}
              placeholder="https://... or /marketplace/your-item"
              className={INPUT_CLASS}
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Button Label
            </label>
            <select
              value={ctaLabel}
              onChange={(e) => setCtaLabel(e.target.value)}
              className={INPUT_CLASS}
            >
              {AD_CTA_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* STEP 2: Creative Upload */}
      {step === 2 && (
        <div className="space-y-5">
          {/* Main image */}
          <div className="rounded-xl border border-white/[0.08] bg-forest-950/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-white">
                  Main Advertisement Image *
                </p>
                <p className="text-[11px] text-slate-400">
                  JPG, PNG, or WebP up to 5MB. Recommended landscape 16:9 for Standard or vertical/square for Launch.
                </p>
              </div>
              <label className="btn-secondary cursor-pointer px-3 py-1.5 text-xs">
                <UploadIcon className="h-3.5 w-3.5" />
                <span>{uploadingField === "main" ? "Uploading…" : imageUrl ? "Replace Image" : "Upload Image"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={Boolean(uploadingField)}
                  onChange={(e) => handleUpload(e.target.files?.[0], "main")}
                />
              </label>
            </div>

            {imageUrl && (
              <div className="relative mt-3 overflow-hidden rounded-xl border border-white/10">
                <img
                  src={imageUrl}
                  alt="Main advert creative"
                  className="max-h-56 w-full bg-black object-cover"
                />
                <button
                  type="button"
                  onClick={() => setImageUrl("")}
                  aria-label="Remove main image"
                  className="absolute right-2 top-2 rounded-lg bg-black/75 p-1.5 text-white hover:bg-rose-600"
                >
                  <CloseIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Optional Logo */}
          <div className="rounded-xl border border-white/[0.08] bg-forest-950/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-white">
                  Brand / Business Logo (Optional)
                </p>
                <p className="text-[11px] text-slate-400">
                  JPG, PNG, or WebP up to 5MB.
                </p>
              </div>
              <label className="btn-secondary cursor-pointer px-3 py-1.5 text-xs">
                <UploadIcon className="h-3.5 w-3.5" />
                <span>{uploadingField === "logo" ? "Uploading…" : logoUrl ? "Replace Logo" : "Upload Logo"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={Boolean(uploadingField)}
                  onChange={(e) => handleUpload(e.target.files?.[0], "logo")}
                />
              </label>
            </div>
            {logoUrl && (
              <div className="mt-3 flex items-center gap-3">
                <img
                  src={logoUrl}
                  alt="Advertiser logo"
                  className="h-14 w-14 rounded-xl border border-white/15 object-cover"
                />
                <button
                  type="button"
                  onClick={() => setLogoUrl("")}
                  className="text-xs text-rose-300 hover:underline"
                >
                  Remove logo
                </button>
              </div>
            )}
          </div>

          {/* Additional Slideshow Photos & Short Video (up to 3 total) */}
          <div className="rounded-xl border border-white/[0.08] bg-forest-950/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-white">
                  Slideshow Gallery &amp; Short Video ({totalMediaCount}/{MAX_AD_TOTAL_MEDIA} total)
                </p>
                <p className="text-[11px] text-slate-400">
                  Add up to 3 photos total, OR up to 2 photos + 1 short video (max {MAX_AD_VIDEO_SECONDS}s, 10MB). Plays as a slideshow on popups and ad cards.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {totalMediaCount < MAX_AD_TOTAL_MEDIA && photoUrls.length < maxPhotosAllowed && (
                  <label className="btn-secondary cursor-pointer px-3 py-1.5 text-xs">
                    <UploadIcon className="h-3.5 w-3.5" />
                    <span>{uploadingField === "supporting" ? "Uploading…" : "Add Photo"}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      disabled={Boolean(uploadingField)}
                      onChange={(e) => {
                        handleUpload(e.target.files?.[0], "supporting");
                        e.target.value = "";
                      }}
                    />
                  </label>
                )}
                {videoUrls.length === 0 && photoUrls.length < MAX_AD_TOTAL_MEDIA && totalMediaCount < MAX_AD_TOTAL_MEDIA && (
                  <label className="btn-secondary cursor-pointer px-3 py-1.5 text-xs">
                    <UploadIcon className="h-3.5 w-3.5" />
                    <span>{uploadingField === "video" ? "Uploading…" : "Add Short Video (≤20s)"}</span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime"
                      className="hidden"
                      disabled={Boolean(uploadingField)}
                      onChange={(e) => {
                        handleUpload(e.target.files?.[0], "video");
                        e.target.value = "";
                      }}
                    />
                  </label>
                )}
              </div>
            </div>
            {supportingImages.length > 0 && (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {supportingImages.map((url, idx) => {
                  const isVid = isAdVideoUrl(url);
                  return (
                    <div key={url} className="relative overflow-hidden rounded-lg border border-white/10 bg-black">
                      {isVid ? (
                        <video
                          src={url}
                          muted
                          playsInline
                          controls
                          className="h-24 w-full object-cover"
                        />
                      ) : (
                        <img src={url} alt={`Slide ${idx + 2}`} className="h-24 w-full object-cover" />
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setSupportingImages((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="Remove media"
                        className="absolute right-1 top-1 rounded bg-black/75 p-1 text-white hover:bg-rose-600"
                      >
                        <CloseIcon className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* STEP 3: Advertising Placement (Unified ₦1,000/24h Plan) */}
      {step === 3 && (
        <div className="space-y-4">
          <div className="rounded-xl border border-gold-500/40 bg-gold-500/10 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-white sm:text-sm">
                {AD_FORMATS[0].label}
              </span>
              <span className="shrink-0 text-xs font-extrabold text-gold-300">
                {formatNaira(dailyRate)}/24h
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              {AD_FORMATS[0].summary}
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-forest-950/60 p-4">
            <p className="text-xs font-semibold text-white">
              Select where your advert should appear (all included for {formatNaira(dailyRate)}/24h):
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {AD_PLACEMENTS.map((p) => {
                const checked = placements.includes(p.key);
                return (
                  <label
                    key={p.key}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition ${
                      checked
                        ? "border-brand-500/45 bg-brand-600/15"
                        : "border-white/[0.08] bg-white/[0.02]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={isPaidAlready}
                      onChange={() => togglePlacement(p.key)}
                      className="mt-0.5 accent-brand-500"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white">{p.label}</p>
                      <p className="text-[11px] text-slate-400">{p.description}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: Audience & Locations */}
      {step === 4 && (
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Intended Audience Group
            </label>
            <select
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value)}
              className={INPUT_CLASS}
            >
              {AD_AUDIENCES.map((aud) => (
                <option key={aud} value={aud}>
                  {aud}
                </option>
              ))}
            </select>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-slate-300">
              Relevant Locations Around MOUAU &amp; Umudike
            </p>
            <div className="flex flex-wrap gap-2">
              {LOCATIONS.map((loc) => {
                const active = targetLocations.includes(loc);
                return (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => toggleLocation(loc)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? "border-brand-500 bg-brand-600/20 text-brand-200"
                        : "border-white/[0.1] bg-forest-950/60 text-slate-300 hover:border-white/25"
                    }`}
                  >
                    {loc}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] text-slate-400">
              Actual impressions and clicks are tracked honestly once approved and live — we do not display estimated or guaranteed impression promises.
            </p>
          </div>
        </div>
      )}

      {/* STEP 5: Duration & Pricing */}
      {step === 5 && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Preferred Campaign Start Date &amp; Time
              </label>
              <input
                type="datetime-local"
                disabled={isPaidAlready}
                value={startsAtLocal}
                onChange={(e) => setStartsAtLocal(e.target.value)}
                className={INPUT_CLASS}
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Note: Campaign runs for {durationDays * 24} hours once approved and active.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Duration (Days · {settings.min_duration_days}–{settings.max_duration_days} days)
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                disabled={isPaidAlready}
                value={durationInput}
                onChange={(e) => {
                  const digits = e.target.value.replace(/[^\d]/g, "");
                  setDurationInput(digits);
                  if (digits !== "") {
                    const parsed = Number(digits);
                    if (Number.isFinite(parsed) && parsed > 0) {
                      setDurationDays(
                        Math.min(settings.max_duration_days, Math.max(settings.min_duration_days, parsed))
                      );
                    }
                  }
                }}
                onBlur={() => {
                  const parsed = Number(durationInput);
                  const clamped = Math.max(
                    settings.min_duration_days,
                    Math.min(settings.max_duration_days, Number.isFinite(parsed) && parsed >= 1 ? parsed : settings.min_duration_days)
                  );
                  setDurationDays(clamped);
                  setDurationInput(String(clamped));
                }}
                placeholder={String(settings.min_duration_days)}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="rounded-xl border border-gold-500/30 bg-gold-500/[0.06] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
              <span>Placement rate:</span>
              <span className="font-semibold text-white">{formatNaira(dailyRate)} / 24 hours</span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
              <span>Duration:</span>
              <span className="font-semibold text-white">
                {durationDays} {durationDays === 1 ? "day" : "days"} ({durationDays * 24} hours)
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
              <span>Estimated expiry:</span>
              <span className="font-medium text-slate-200">
                {expiryDateObj.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}
              </span>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-gold-500/20 pt-3">
              <span className="text-sm font-bold text-white">Total Campaign Cost</span>
              <span className="text-xl font-extrabold tabular-nums text-gold-300">
                {formatNaira(totalCostNgn)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* STEP 6: Preview, Safety Agreement & Paystack Checkout */}
      {step === 6 && (
        <div className="space-y-5">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-brand-400">
              Live User Preview ({effectiveFormat === "fullscreen" ? "Full-Screen Launch" : placements.includes("launch") ? "Sponsored Feeds + Full-Screen Launch" : "Sponsored Feeds"})
            </p>
            <div className="mx-auto max-w-md">
              <SponsoredAdCard ad={previewAd} preview />
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-forest-950/70 p-4 text-xs text-slate-300 space-y-2">
            <div className="flex items-center gap-2 font-semibold text-amber-300">
              <ShieldIcon className="h-4 w-4 shrink-0" />
              <span>Advertising Safety &amp; Review Terms</span>
            </div>
            <ul className="list-disc space-y-1 pl-4 text-[11px] text-slate-300">
              {AD_GUIDELINES.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
            <label className="mt-2 flex cursor-pointer items-start gap-2 rounded-lg border border-white/10 bg-white/[0.03] p-2.5">
              <input
                type="checkbox"
                checked={agreedToTerms}
                onChange={(e) => setAgreedToTerms(e.target.checked)}
                className="mt-0.5 accent-brand-500"
              />
              <span className="text-xs font-medium text-white">
                I confirm this advertisement complies with all MOUAU Connect safety rules and understand violations may be removed without refund.
              </span>
            </label>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            {!isPaidAlready && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSaveAndMaybePay("draft")}
                className="btn-secondary"
              >
                Save as Draft
              </button>
            )}

            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSaveAndMaybePay(isPaidAlready ? "draft" : "pay")}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gold-500 px-5 py-2.5 text-xs font-bold text-forest-950 transition hover:bg-gold-400 disabled:opacity-60 sm:text-sm"
            >
              <span>
                {submitting
                  ? "Processing…"
                  : isPaidAlready
                  ? "Save Campaign Updates"
                  : `Pay ${formatNaira(totalCostNgn)} & Launch Advert`}
              </span>
              <ArrowRightIcon className="h-4 w-4 shrink-0" />
            </button>
          </div>
        </div>
      )}

      {/* Navigation Buttons */}
      <div className="flex items-center justify-between border-t border-white/[0.08] pt-4">
        <button
          type="button"
          onClick={() => setStep((s) => Math.max(1, s - 1))}
          disabled={step === 1}
          className="btn-secondary px-3 py-2 text-xs disabled:opacity-40"
        >
          <ArrowLeftIcon className="h-3.5 w-3.5" />
          <span>Previous</span>
        </button>

        {step < STEPS.length && (
          <button
            type="button"
            onClick={goNext}
            className="btn-primary px-4 py-2 text-xs"
          >
            <span>Next Step</span>
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
