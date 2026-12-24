"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  fetchEventBySlugForEdit,
  publishBlogArticle,
  publishBusinessListing,
  publishEventListing,
  publishOpportunityListing,
  publishServiceListing,
  publishAccommodationListing,
  publishLostFoundListing,
  updateEventListing,
  uploadAccommodationMedia,
  uploadBlogImage,
  uploadBlogMedia,
  uploadBusinessImage,
  uploadBusinessMedia,
  uploadLostFoundImage,
  uploadOpportunityImage,
} from "@/lib/data/publishingClient";
import { uploadChatMedia } from "@/lib/data/chatMediaClient";
import { LostFoundCameraModal } from "@/components/publish/LostFoundCameraModal";
import {
  ACCOMMODATION_PUBLISH_FEE_NGN,
  EVENT_PUBLISH_FEE_NGN,
  IS_ACCOMMODATION_PUBLISHING_PAID,
  IS_EVENT_PUBLISHING_PAID,
  getPublishingPlanStatus,
} from "@/lib/constants/publishingPlan";
import { USER_LOCATIONS } from "@/lib/constants/accountCategories";
import {
  canPublishAccommodation,
  getRoleApplicationStatus,
  ROLE_APPLICATION_STATUS_META,
} from "@/lib/constants/accountCategories";
import { formatNairaText, INPUT_CLASS } from "@/lib/utils/format";
import { AlertIcon, ArrowLeftIcon, CheckCircleIcon, CloseIcon, UploadIcon } from "@/components/ui/Icons";
import { EventsBackButton } from "@/components/events/EventsBackButton";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

const TABS = [
  { key: "event", label: "Event" },
  { key: "service", label: "Service" },
  { key: "accommodation", label: "Accommodation" },
  { key: "business", label: "Business" },
  { key: "opportunity", label: "Opportunity" },
  { key: "blog", label: "Blog" },
  { key: "lost-found", label: "Lost & Found" },
];

const PUBLISH_LOCATIONS = [...new Set([...USER_LOCATIONS, "Other"])];
const BUSINESS_CATS = [
  "Restaurant",
  "Food Vendor",
  "Cafe & Bakery",
  "Workspace & Tech",
  "Beauty & Grooming",
  "Retail & Gadgets",
  "Other",
];
const MAX_OPPORTUNITY_IMAGES = 6;
const OPPORTUNITY_CATS = [
  "Scholarship",
  "Internship",
  "SIWES",
  "Grant",
  "Fellowship",
  "Competition",
  "Tech Bootcamp",
  "Training Programme",
  "Other",
];
const BLOG_CATS = [
  "Business & Campus Gist",
  "Career Development",
  "Lifestyle & Food",
  "Campus News & Events",
  "Tech & Innovation",
  "Other",
];

const MAX_GALLERY_MEDIA_ITEMS = 10;
const MAX_GALLERY_VIDEOS = 2;
const MAX_SHORT_VIDEO_SECONDS = 60;

function readVideoDurationSeconds(file) {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement("video");
    let settled = false;
    const finish = (dur) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(objectUrl);
      resolve(dur);
    };
    const timer = setTimeout(() => finish(null), 2500);
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      clearTimeout(timer);
      const dur = Number.isFinite(video.duration) ? video.duration : null;
      finish(dur);
    };
    video.onerror = () => {
      clearTimeout(timer);
      finish(null);
    };
    video.src = objectUrl;
  });
}

function MediaGalleryPickerField({
  title,
  subtitle,
  items = [],
  onAddFiles,
  onRemoveItem,
  onOpenCamera,
}) {
  const videoCount = items.filter((m) => m.kind === "video").length;
  const imageCount = items.length - videoCount;
  const remainingSlots = MAX_GALLERY_MEDIA_ITEMS - items.length;
  const canAddMore = remainingSlots > 0;

  return (
    <div className="rounded-xl border border-white/[0.08] bg-forest-950/60 p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-white">{title}</p>
          <p className="text-[11px] text-slate-400">{subtitle}</p>
          <p className="mt-1 text-[11px] font-medium text-brand-300/90">
            {items.length}/{MAX_GALLERY_MEDIA_ITEMS} total ({imageCount} photo{imageCount === 1 ? "" : "s"}, {videoCount}/{MAX_GALLERY_VIDEOS} video{videoCount === 1 ? "" : "s"} · max {MAX_SHORT_VIDEO_SECONDS}s per video)
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <label
          className={`btn-secondary px-3 py-2 text-xs ${
            !canAddMore ? "pointer-events-none opacity-50" : "cursor-pointer"
          }`}
        >
          <UploadIcon className="h-3.5 w-3.5" />
          <span>
            {!canAddMore
              ? `Limit Reached (${MAX_GALLERY_MEDIA_ITEMS}/${MAX_GALLERY_MEDIA_ITEMS})`
              : `Add Photos / Videos (${items.length}/${MAX_GALLERY_MEDIA_ITEMS})`}
          </span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
            multiple
            disabled={!canAddMore}
            className="hidden"
            onChange={(e) => {
              onAddFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
        <button
          type="button"
          disabled={!canAddMore}
          onClick={onOpenCamera}
          className="btn-secondary px-3 py-2 text-xs disabled:opacity-50"
        >
          <span>Snap Photo</span>
        </button>
      </div>

      {items.length > 0 && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
          {items.map((item, idx) => (
            <div
              key={item.id}
              className="relative overflow-hidden rounded-xl border border-white/[0.1] bg-forest-900"
            >
              {item.kind === "video" ? (
                <video
                  src={item.previewUrl}
                  muted
                  playsInline
                  preload="metadata"
                  className="h-28 w-full bg-black object-cover"
                />
              ) : (
                <img
                  src={item.previewUrl}
                  alt={`Uploaded media ${idx + 1}`}
                  className="h-28 w-full object-cover"
                />
              )}
              <span className="absolute left-2 top-2 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                {item.kind === "video"
                  ? `▶ Video${item.durationSec ? ` · ${Math.round(item.durationSec)}s` : ""}`
                  : idx === 0 && !items.some((m, i) => i < idx && m.kind === "image")
                  ? "Cover"
                  : `#${idx + 1}`}
              </span>
              <button
                type="button"
                onClick={() => onRemoveItem(item.id)}
                aria-label={`Remove media ${idx + 1}`}
                className="absolute right-2 top-2 rounded-full bg-black/75 p-1 text-white hover:bg-rose-600"
              >
                <CloseIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PhotoPickerField({ title, subtitle, photo, onChangePhoto, onOpenCamera, altText }) {
  return (
    <div className="rounded-xl border border-white/[0.08] bg-forest-950/60 p-4 space-y-3">
      <div>
        <p className="text-xs font-semibold text-white">{title}</p>
        <p className="text-[11px] text-slate-400">{subtitle}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <label className="btn-secondary cursor-pointer px-3 py-2 text-xs">
          <UploadIcon className="h-3.5 w-3.5" />
          <span>{photo ? "Change Picture" : "Choose Picture"}</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              if (photo?.previewUrl) URL.revokeObjectURL(photo.previewUrl);
              onChangePhoto({ file, previewUrl: URL.createObjectURL(file) });
            }}
          />
        </label>
        <button
          type="button"
          onClick={onOpenCamera}
          className="btn-secondary px-3 py-2 text-xs"
        >
          <span>Snap Photo</span>
        </button>
      </div>
      {photo?.previewUrl && (
        <div className="relative inline-block overflow-hidden rounded-xl border border-white/10">
          <img
            src={photo.previewUrl}
            alt={altText}
            className="max-h-48 w-full max-w-xs object-cover"
          />
          <button
            type="button"
            onClick={() => {
              URL.revokeObjectURL(photo.previewUrl);
              onChangePhoto(null);
            }}
            aria-label="Remove photo"
            className="absolute right-2 top-2 rounded-lg bg-black/75 p-1.5 text-white hover:bg-rose-600"
          >
            <CloseIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

const EVENT_CATS = [
  "Social & Awards",
  "Social & Entertainment",
  "Parties & Celebrations",
  "Tech Conference",
  "Tech & Innovation",
  "Departmental Event",
  "Fellowship & Faith",
  "Sports & Recreation",
  "Career & Networking",
  "Business & Entrepreneurship",
  "Seminar & Training",
  "Workshop",
  "Scholarships & Opportunities",
  "Community Events",
  "Other",
];
const MAX_EVENT_VIDEOS = 4;
const MAX_EVENT_PHOTOS = 8;
const SERVICE_CATS = [
  "Website Development",
  "Graphic Design",
  "Photography",
  "Catering",
  "Cleaning",
  "Laundry",
  "Hairdressing & Makeup",
  "Private Tutoring",
  "Phone & Laptop Repairs",
  "Other",
];
const ACCOM_TYPES = [
  "Room",
  "Hostel",
  "Self-Contained",
  "Shared Apartment",
  "Roommate Needed",
];

function toLagosLocalDateTime(isoValue) {
  if (!isoValue) return "";
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date).reduce((acc, part) => { acc[part.type] = part.value; return acc; }, {});
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

function PublishHubContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, session, profile, showToast } = useAuthGate();
  const [serverRoleProfile, setServerRoleProfile] = useState(null);

  useEffect(() => {
    let active = true;
    if (!session?.access_token) return;
    fetch("/api/roles/apply", {
      headers: { Authorization: `Bearer ${session.access_token}` },
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (active && j?.profile) setServerRoleProfile(j.profile);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [session?.access_token]);

  const initialType = TABS.some((t) => t.key === searchParams.get("type"))
    ? searchParams.get("type")
    : "event";

  const [activeTab, setActiveTab] = useState(initialType);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [publishedLink, setPublishedLink] = useState(null);

  const [eventForm, setEventForm] = useState({
    title: "",
    category: EVENT_CATS[0],
    customCategory: "",
    startsAt: "",
    endsAt: "",
    dateLabel: "",
    venue: "",
    campusLocation: "",
    directions: "",
    entryFee: "Free",
    description: "",
    registrationInstructions: "",
    registrationUrl: "",
  });
  const [eventDraftRestored, setEventDraftRestored] = useState(false);
  const [eventMedia, setEventMedia] = useState([]); // [{ id, file?, url?, existing?, kind: 'image'|'video', previewUrl }]
  const [editingEventId, setEditingEventId] = useState(null);
  const eventMediaInputRef = useRef(null);
  const planStatus = getPublishingPlanStatus();

  const [serviceForm, setServiceForm] = useState({
    title: "",
    category: SERVICE_CATS[0],
    customCategory: "",
    campusLocation: USER_LOCATIONS[0],
    customLocation: "",
    priceText: "",
    description: "",
  });

  const [businessForm, setBusinessForm] = useState({
    name: "",
    businessType: BUSINESS_CATS[0],
    customType: "",
    campusLocation: USER_LOCATIONS[0],
    customLocation: "",
    address: "",
    contactPhone: "",
    contactEmail: "",
    openingHours: "",
    priceRange: "",
    specialty: "",
    description: "",
  });
  const [businessMedia, setBusinessMedia] = useState([]); // [{ id, kind, file, previewUrl, durationSec }], max 10, max 2 videos
  const [accomMedia, setAccomMedia] = useState([]); // [{ id, kind, file, previewUrl, durationSec }], max 10, max 2 videos

  const [opportunityForm, setOpportunityForm] = useState({
    title: "",
    opportunityType: OPPORTUNITY_CATS[0],
    customType: "",
    sourceName: "",
    campusLocation: USER_LOCATIONS[0],
    customLocation: "",
    benefitText: "",
    deadline: "",
    eligibility: "",
    officialUrl: "",
    description: "",
  });
  const [opportunityPhotos, setOpportunityPhotos] = useState([]); // [{ id, file, previewUrl }], max 6

  const addOpportunityPhotos = (fileList) => {
    const incoming = Array.from(fileList || []).filter(Boolean);
    if (incoming.length === 0) return;

    const remaining = MAX_OPPORTUNITY_IMAGES - opportunityPhotos.length;
    if (remaining <= 0) {
      setError(`You can upload up to ${MAX_OPPORTUNITY_IMAGES} images for an opportunity.`);
      return;
    }

    const accepted = [];
    for (const file of incoming) {
      if (accepted.length >= remaining) {
        setError(`Maximum of ${MAX_OPPORTUNITY_IMAGES} images reached. Extra images were skipped.`);
        break;
      }
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        setError("Please upload JPG, PNG, or WebP images only.");
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        setError("Each image must be 5MB or smaller.");
        continue;
      }
      accepted.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (accepted.length > 0) {
      setError("");
      setOpportunityPhotos((prev) => [...prev, ...accepted].slice(0, MAX_OPPORTUNITY_IMAGES));
    }
  };

  const removeOpportunityPhoto = (photoId) => {
    setOpportunityPhotos((prev) => {
      const target = prev.find((item) => item.id === photoId);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== photoId);
    });
  };

  const [blogForm, setBlogForm] = useState({
    title: "",
    category: BLOG_CATS[0],
    customCategory: "",
    excerpt: "",
    content: "",
  });
  const [blogMedia, setBlogMedia] = useState([]); // [{ id, kind, file, previewUrl, durationSec }], max 10, max 2 videos

  const addGalleryMediaFiles = async (fileList, currentItems, setItems) => {
    const incoming = Array.from(fileList || []).filter(Boolean);
    if (incoming.length === 0) return;

    let runningTotal = currentItems.length;
    let runningVideos = currentItems.filter((m) => m.kind === "video").length;
    const accepted = [];
    const errors = [];

    for (const file of incoming) {
      if (runningTotal >= MAX_GALLERY_MEDIA_ITEMS) {
        errors.push(`Maximum of ${MAX_GALLERY_MEDIA_ITEMS} media items reached (up to ${MAX_GALLERY_VIDEOS} videos and ${MAX_GALLERY_MEDIA_ITEMS} images total).`);
        break;
      }

      const isVideo =
        String(file.type || "").startsWith("video/") ||
        /\.(mp4|webm|mov|m4v)$/i.test(file.name || "");

      if (isVideo) {
        if (runningVideos >= MAX_GALLERY_VIDEOS) {
          errors.push(`Maximum of ${MAX_GALLERY_VIDEOS} videos allowed per post.`);
          continue;
        }
        if (!["video/mp4", "video/webm", "video/quicktime"].includes(file.type) && !/\.(mp4|webm|mov|m4v)$/i.test(file.name || "")) {
          errors.push("Please upload MP4, WebM, or MOV videos only.");
          continue;
        }
        if (file.size > 25 * 1024 * 1024) {
          errors.push("Each video must be 25MB or smaller.");
          continue;
        }
        const durationSec = await readVideoDurationSeconds(file);
        if (durationSec !== null && durationSec > MAX_SHORT_VIDEO_SECONDS) {
          errors.push(`"${file.name}" is ${Math.round(durationSec)}s long. Videos must be ${MAX_SHORT_VIDEO_SECONDS}s or shorter.`);
          continue;
        }
        accepted.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          kind: "video",
          file,
          previewUrl: URL.createObjectURL(file),
          durationSec,
        });
        runningTotal += 1;
        runningVideos += 1;
      } else {
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
          errors.push("Images must be JPG, PNG, or WebP format.");
          continue;
        }
        if (file.size > 5 * 1024 * 1024) {
          errors.push("Each image must be 5MB or smaller.");
          continue;
        }
        accepted.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          kind: "image",
          file,
          previewUrl: URL.createObjectURL(file),
          durationSec: null,
        });
        runningTotal += 1;
      }
    }

    if (accepted.length > 0) {
      setItems((prev) => [...prev, ...accepted].slice(0, MAX_GALLERY_MEDIA_ITEMS));
    }
    setError(errors[0] || "");
  };

  const removeGalleryMediaItem = (itemId, setItems) => {
    setItems((prev) => {
      const target = prev.find((m) => m.id === itemId);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((m) => m.id !== itemId);
    });
  };

  const [accomForm, setAccomForm] = useState({
    title: "",
    listingType: ACCOM_TYPES[0],
    priceNgn: "",
    pricePeriod: "per year",
    campusLocation: USER_LOCATIONS[0],
    customLocation: "",
    area: "",
    description: "",
  });

  const [lfForm, setLfForm] = useState({
    itemStatus: "LOST",
    title: "",
    campusLocation: USER_LOCATIONS[0],
    customLocation: "",
    areaDetail: "",
    description: "",
    contactInstructions: "",
  });
  const [lfPhoto, setLfPhoto] = useState(null); // { file, previewUrl }
  const [cameraTarget, setCameraTarget] = useState(null); // "business" | "blog" | "lost-found" | null

  useEffect(() => {
    const t = searchParams.get("type");
    if (t && TABS.some((tab) => tab.key === t)) {
      setActiveTab(t);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!user?.id) return;
    if (searchParams.get("edit")) { setEventDraftRestored(true); return; }
    try {
      const saved = sessionStorage.getItem(`mouau-event-draft-${user.id}`);
      if (saved) setEventForm((current) => ({ ...current, ...JSON.parse(saved) }));
    } catch {}
    setEventDraftRestored(true);
  }, [user?.id, searchParams]);

  useEffect(() => {
    if (!eventDraftRestored || !user?.id || searchParams.get("edit")) return;
    try { sessionStorage.setItem(`mouau-event-draft-${user.id}`, JSON.stringify(eventForm)); } catch {}
  }, [eventDraftRestored, eventForm, user?.id, searchParams]);

  useEffect(() => {
    const editSlug = searchParams.get("edit");
    if (!editSlug || !user?.id) return;
    let active = true;
    fetchEventBySlugForEdit(editSlug, user.id).then((ev) => {
      if (!active || !ev) return;
      setActiveTab("event");
      setEditingEventId(ev.id);
      const isPresetCat = EVENT_CATS.slice(0, -1).includes(ev.category);
      setEventForm({
        title: ev.title || "",
        category: isPresetCat ? ev.category : "Other",
        customCategory: isPresetCat ? "" : ev.category || "",
        startsAt: toLagosLocalDateTime(ev.starts_at),
        endsAt: toLagosLocalDateTime(ev.ends_at),
        dateLabel: ev.date_label || "",
        venue: ev.venue || "",
        campusLocation: ev.campus_location || "",
        directions: ev.directions || "",
        entryFee: ev.entry_fee || "Free",
        description: ev.description || "",
        registrationInstructions: ev.registration_instructions || "",
        registrationUrl: ev.registration_url || "",
      });
      const existingList = Array.isArray(ev.media_urls) && ev.media_urls.length > 0
        ? ev.media_urls
        : ev.flyer_url
        ? [{ url: ev.flyer_url, type: "image" }]
        : [];
      setEventMedia(
        existingList
          .filter((m) => m?.url)
          .map((m, idx) => ({
            id: `existing-${idx}-${Date.now()}`,
            url: m.url,
            existing: true,
            kind: m.type === "video" ? "video" : "image",
            previewUrl: m.url,
          }))
      );
    });
    return () => {
      active = false;
    };
  }, [searchParams, user?.id]);

  const effectiveRoleProfile = serverRoleProfile
    ? { ...(profile || {}), ...serverRoleProfile }
    : profile;
  const displayName =
    profile?.full_name || user?.user_metadata?.full_name || "MOUAU Member";
  const isVerified = profile?.kyc_status === "approved";
  const hasAccommodationPermission = canPublishAccommodation(effectiveRoleProfile);
  const agentStatus = getRoleApplicationStatus(effectiveRoleProfile, "accommodation_agent");
  const ownerStatus = getRoleApplicationStatus(effectiveRoleProfile, "property_owner");
  const isVerifiedBlogger =
    Boolean(profile?.is_verified_blogger) ||
    getRoleApplicationStatus(effectiveRoleProfile, "blogger_creator") === "approved";

  const handlePickEventMedia = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;

    const currentVideos = eventMedia.filter((m) => m.kind === "video").length;
    const currentPhotos = eventMedia.filter((m) => m.kind === "image").length;
    let addedVideos = 0;
    let addedPhotos = 0;
    const accepted = [];

    for (const file of files) {
      const isVideo = file.type.startsWith("video/");
      const isImage = file.type.startsWith("image/");
      if (!isVideo && !isImage) {
        setError("Choose JPG, PNG, WebP, MP4, or WebM event media.");
        continue;
      }
      if (isImage && !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        setError("Event photos must be JPG, PNG, or WebP images.");
        continue;
      }
      if (isVideo && !["video/mp4", "video/webm"].includes(file.type)) {
        setError("Event videos must be MP4 or WebM files.");
        continue;
      }
      if (isImage) {
        if (currentPhotos + addedPhotos >= MAX_EVENT_PHOTOS) {
          setError(`You can upload a maximum of ${MAX_EVENT_PHOTOS} event photos.`);
          continue;
        }
      }
      if (file.size > (isVideo ? 25 : 8) * 1024 * 1024) {
        setError(`Each event ${isVideo ? "video" : "photo"} must be ${isVideo ? "25" : "8"}MB or smaller.`);
        continue;
      }
      if (isImage) addedPhotos += 1;
      if (isVideo) {
        if (currentVideos + addedVideos >= MAX_EVENT_VIDEOS) {
          setError(`You can upload a maximum of ${MAX_EVENT_VIDEOS} videos per event.`);
          continue;
        }
        addedVideos += 1;
      }
      accepted.push({
        id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        kind: isVideo ? "video" : "image",
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (accepted.length > 0) {
      setError("");
      setEventMedia((prev) => [...prev, ...accepted]);
    }
  };

  const removeEventMediaItem = (id) => {
    setEventMedia((prev) => {
      const target = prev.find((m) => m.id === id);
      if (target?.previewUrl && !target.existing) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((m) => m.id !== id);
    });
  };

  const payListingFeeIfRequired = async (feeNgn, label) => {
    if (planStatus.isFreePromoActive) return { ok: true };
    const verifyEventPayment = async (reference) => {
      const supabase = getSupabaseBrowserClient();
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (!token) return { ok: false, error: "Please log in again to verify your payment.", status: 401 };
      const response = await fetch("/api/events/verify-publish-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ reference }),
      });
      const result = await response.json();
      return { ok: response.ok && result.ok, error: result.error, status: response.status, code: result.code };
    };
    if (label === "event") {
      const pendingRef = sessionStorage.getItem(`mouau-pending-event-payment-${user.id}`);
      if (pendingRef) {
        try {
          const priorResult = await verifyEventPayment(pendingRef);
          if (priorResult.ok) {
            sessionStorage.removeItem(`mouau-pending-event-payment-${user.id}`);
            return { ok: true };
          }
          if (priorResult.code === "payment_failed") sessionStorage.removeItem(`mouau-pending-event-payment-${user.id}`);
          else return { ok: false, error: priorResult.error || "Retry verification with the same transaction reference." };
        } catch {
          return { ok: false, error: "Payment status could not be checked. Retry before starting another payment." };
        }
      }
    }
    const publicKey = process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY;
    if (!publicKey) {
      return {
        ok: false,
        error: "Your 1-month free plan has ended. Paystack checkout is required to publish.",
      };
    }
    if (!window.PaystackPop) {
      await new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = "https://js.paystack.co/v1/inline.js";
        s.async = true;
        s.onload = resolve;
        s.onerror = () => reject(new Error("Could not load Paystack."));
        document.head.appendChild(s);
      });
    }
    const reference = `CC-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    if (label === "event") sessionStorage.setItem(`mouau-pending-event-payment-${user.id}`, reference);
    return new Promise((resolve) => {
      let callbackStarted = false;
      const handler = window.PaystackPop.setup({
        key: publicKey,
        email: user?.email || "member@mouauconnect.com",
        amount: feeNgn * 100,
        currency: "NGN",
        ref: reference,
        metadata: { listing_type: label, user_id: user?.id },
        callback: async (response) => {
          callbackStarted = true;
          if (label !== "event") return resolve({ ok: true });
          try {
            const result = await verifyEventPayment(response?.reference || reference);
            if (result.ok) sessionStorage.removeItem(`mouau-pending-event-payment-${user.id}`);
            resolve(result.ok
              ? { ok: true }
              : { ok: false, error: result.error || "Payment verification failed. Retry with the same transaction reference." });
          } catch {
            resolve({ ok: false, error: "Could not verify the payment. Retry verification before making another payment." });
          }
        },
        onClose: () => {
          if (label === "event" && !callbackStarted) sessionStorage.removeItem(`mouau-pending-event-payment-${user.id}`);
          resolve({ ok: false, error: "Payment cancelled." });
        },
      });
      handler.openIframe();
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError("");
    setPublishedLink(null);
    if (!user?.id) return;

    if (activeTab === "event" && eventForm.category === "Other" && eventForm.customCategory.trim().length < 2) {
      setError("Please enter your custom event category.");
      return;
    }

    if (activeTab === "event") {
      const start = new Date(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(eventForm.startsAt) ? `${eventForm.startsAt}:00+01:00` : eventForm.startsAt);
      const end = eventForm.endsAt ? new Date(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(eventForm.endsAt) ? `${eventForm.endsAt}:00+01:00` : eventForm.endsAt) : null;
      const fee = eventForm.entryFee.trim();
      const feeAmounts = fee.match(/[\d,]+(?:\.\d{1,2})?/g) || [];
      if (eventForm.title.trim().length < 3) return setError("Enter an event title with at least 3 characters.");
      if (!eventForm.category.trim()) return setError("Select an event category.");
      if (eventForm.description.trim().length < 10) return setError("Add an event description with at least 10 characters.");
      if (!eventForm.venue.trim()) return setError("Enter the event venue.");
      if (!eventForm.campusLocation.trim()) return setError("Enter the town or general location.");
      if (!/^free(?:\b|\s*\()/i.test(fee) && (!feeAmounts.length || !feeAmounts.some((amount) => Number(amount.replaceAll(",", "")) > 0))) return setError("Enter a valid entry fee or enter Free.");
      if (!eventForm.startsAt || Number.isNaN(start.getTime())) return setError("Enter a valid start date and time.");
      if (start.getTime() < Date.now() - 60_000) return setError("The event start must be in the future.");
      if (end && (Number.isNaN(end.getTime()) || end <= start)) return setError("The event end must be after the start.");
      if (eventForm.registrationUrl.trim()) {
        try { const url = new URL(eventForm.registrationUrl); if (!["http:", "https:"].includes(url.protocol)) throw new Error(); }
        catch { return setError("Enter a valid registration link beginning with http:// or https://."); }
      }
    }

    setSubmitting(true);

    if (
      !editingEventId &&
      ((activeTab === "event" && IS_EVENT_PUBLISHING_PAID) ||
        (activeTab === "accommodation" && IS_ACCOMMODATION_PUBLISHING_PAID))
    ) {
      const feeNgn =
        activeTab === "event" ? EVENT_PUBLISH_FEE_NGN : ACCOMMODATION_PUBLISH_FEE_NGN;
      try {
        const payRes = await payListingFeeIfRequired(feeNgn, activeTab);
        if (!payRes.ok) {
          setSubmitting(false);
          setError(payRes.error || "Payment is required to publish.");
          return;
        }
      } catch (err) {
        setSubmitting(false);
        setError(err?.message || "Payment failed.");
        return;
      }
    }

    let result = { item: null, error: "Unsupported type" };
    let href = "/";

    if (activeTab === "event") {
      const uploadedMedia = [];
      for (const item of eventMedia) {
        if (item.existing && item.url) {
          uploadedMedia.push({ url: item.url, type: item.kind });
          continue;
        }
        const { url, error: upErr } = await uploadChatMedia(user.id, item.file, {
          name: item.file.name,
          fallbackExt: item.kind === "video" ? "mp4" : "jpg",
        });
        if (upErr) {
          setSubmitting(false);
          setError(upErr);
          return;
        }
        if (url) uploadedMedia.push({ url, type: item.kind });
      }
      const resolvedCategory =
        eventForm.category === "Other"
          ? eventForm.customCategory.trim()
          : eventForm.category;

      if (editingEventId) {
        result = await updateEventListing({
          eventId: editingEventId,
          userId: user.id,
          ...eventForm,
          category: resolvedCategory,
          mediaItems: uploadedMedia,
        });
      } else {
        result = await publishEventListing({
          userId: user.id,
          organiserName: displayName,
          ...eventForm,
          category: resolvedCategory,
          mediaItems: uploadedMedia,
        });
      }
      href = `/events/${result.item?.slug || ""}`;
    } else if (activeTab === "service") {
      if (serviceForm.category === "Other" && !serviceForm.customCategory.trim()) {
        setSubmitting(false);
        return setError("Please type your custom service category.");
      }
      if (serviceForm.campusLocation === "Other" && !serviceForm.customLocation.trim()) {
        setSubmitting(false);
        return setError("Please type your service location.");
      }
      const resolvedServiceCat =
        serviceForm.category === "Other"
          ? serviceForm.customCategory.trim()
          : serviceForm.category;
      const resolvedServiceLoc =
        serviceForm.campusLocation === "Other"
          ? serviceForm.customLocation.trim()
          : serviceForm.campusLocation;
      result = await publishServiceListing({
        userId: user.id,
        providerName: displayName,
        providerVerified:
          isVerified ||
          getRoleApplicationStatus(profile, "service_provider") === "approved",
        ...serviceForm,
        category: resolvedServiceCat,
        campusLocation: resolvedServiceLoc,
      });
      href = `/services/${result.item?.slug || ""}`;
    } else if (activeTab === "business") {
      if (businessForm.businessType === "Other" && !businessForm.customType.trim()) {
        setSubmitting(false);
        return setError("Please type your business category.");
      }
      if (businessForm.campusLocation === "Other" && !businessForm.customLocation.trim()) {
        setSubmitting(false);
        return setError("Please type your business location.");
      }
      const uploadedBizMedia = [];
      for (const item of businessMedia.slice(0, MAX_GALLERY_MEDIA_ITEMS)) {
        const uploaded = await uploadBusinessMedia(user.id, item.file);
        if (uploaded.error) {
          setSubmitting(false);
          setError(uploaded.error);
          return;
        }
        if (uploaded.url) uploadedBizMedia.push({ url: uploaded.url, type: uploaded.type || item.kind });
      }
      result = await publishBusinessListing({
        userId: user.id,
        verified:
          isVerified ||
          getRoleApplicationStatus(profile, "business_owner") === "approved",
        ...businessForm,
        businessType:
          businessForm.businessType === "Other"
            ? businessForm.customType.trim()
            : businessForm.businessType,
        campusLocation:
          businessForm.campusLocation === "Other"
            ? businessForm.customLocation.trim()
            : businessForm.campusLocation,
        mediaItems: uploadedBizMedia,
      });
      href = `/food-and-businesses/${result.item?.slug || ""}`;
    } else if (activeTab === "opportunity") {
      if (opportunityForm.opportunityType === "Other" && !opportunityForm.customType.trim()) {
        setSubmitting(false);
        return setError("Please enter the opportunity type.");
      }
      if (opportunityForm.campusLocation === "Other" && !opportunityForm.customLocation.trim()) {
        setSubmitting(false);
        return setError("Please type the opportunity location.");
      }
      const uploadedOpportunityUrls = [];
      for (const photoItem of opportunityPhotos.slice(0, MAX_OPPORTUNITY_IMAGES)) {
        const uploaded = await uploadOpportunityImage(user.id, photoItem.file);
        if (uploaded.error) {
          setSubmitting(false);
          setError(uploaded.error);
          return;
        }
        if (uploaded.url) uploadedOpportunityUrls.push(uploaded.url);
      }
      result = await publishOpportunityListing({
        userId: user.id,
        posterName: displayName,
        ...opportunityForm,
        opportunityType:
          opportunityForm.opportunityType === "Other"
            ? opportunityForm.customType.trim()
            : opportunityForm.opportunityType,
        campusLocation:
          opportunityForm.campusLocation === "Other"
            ? opportunityForm.customLocation.trim()
            : opportunityForm.campusLocation,
        imageUrls: uploadedOpportunityUrls,
      });
      href = `/opportunities/${result.item?.slug || ""}`;
    } else if (activeTab === "blog") {
      if (blogForm.category === "Other" && !blogForm.customCategory.trim()) {
        setSubmitting(false);
        return setError("Please enter your blog category.");
      }
      const uploadedBlogMedia = [];
      for (const item of blogMedia.slice(0, MAX_GALLERY_MEDIA_ITEMS)) {
        const uploaded = await uploadBlogMedia(user.id, item.file);
        if (uploaded.error) {
          setSubmitting(false);
          setError(uploaded.error);
          return;
        }
        if (uploaded.url) uploadedBlogMedia.push({ url: uploaded.url, type: uploaded.type || item.kind });
      }
      result = await publishBlogArticle({
        userId: user.id,
        authorUsername: profile?.username || "",
        authorName: displayName,
        isVerifiedBlogger: isVerifiedBlogger,
        ...blogForm,
        category:
          blogForm.category === "Other"
            ? blogForm.customCategory.trim()
            : blogForm.category,
        mediaItems: uploadedBlogMedia,
      });
      href = `/bloggers/articles/${result.item?.slug || ""}`;
    } else if (activeTab === "accommodation") {
      if (!hasAccommodationPermission) {
        setSubmitting(false);
        return setError(
          "Only administrator-approved Accommodation Agents or Property Owners / Landlords can publish accommodation listings. Apply in My Account -> Role Verification."
        );
      }
      if (accomForm.campusLocation === "Other" && !accomForm.customLocation.trim()) {
        setSubmitting(false);
        return setError("Please type your accommodation location.");
      }
      const uploadedAccomMedia = [];
      for (const item of accomMedia.slice(0, MAX_GALLERY_MEDIA_ITEMS)) {
        const uploaded = await uploadAccommodationMedia(user.id, item.file);
        if (uploaded.error) {
          setSubmitting(false);
          setError(uploaded.error);
          return;
        }
        if (uploaded.url) uploadedAccomMedia.push({ url: uploaded.url, type: uploaded.type || item.kind });
      }
      result = await publishAccommodationListing({
        userId: user.id,
        listerName: displayName,
        listerVerified: isVerified || hasAccommodationPermission,
        ...accomForm,
        campusLocation:
          accomForm.campusLocation === "Other"
            ? accomForm.customLocation.trim()
            : accomForm.campusLocation,
        mediaItems: uploadedAccomMedia,
      });
      href = `/accommodation/${result.item?.slug || ""}`;
    } else if (activeTab === "lost-found") {
      if (lfForm.campusLocation === "Other" && !lfForm.customLocation.trim()) {
        setSubmitting(false);
        return setError("Please type your Lost & Found location.");
      }
      let lfImageUrl = null;
      if (lfPhoto?.file) {
        const uploaded = await uploadLostFoundImage(user.id, lfPhoto.file);
        if (uploaded.error) {
          setSubmitting(false);
          setError(uploaded.error);
          return;
        }
        lfImageUrl = uploaded.url;
      }
      result = await publishLostFoundListing({
        userId: user.id,
        ...lfForm,
        campusLocation:
          lfForm.campusLocation === "Other"
            ? lfForm.customLocation.trim()
            : lfForm.campusLocation,
        imageUrl: lfImageUrl,
      });
      href = `/lost-and-found/${result.item?.slug || ""}`;
    }

    setSubmitting(false);
    if (result.error) {
      setError(result.error);
      return;
    }

    setPublishedLink({ href, title: result.item?.title || result.item?.name || "Your listing" });
    showToast("Published live on MOUAU Connect!");
    router.refresh();

    if (activeTab === "event") {
      eventMedia.forEach((m) => m.previewUrl && URL.revokeObjectURL(m.previewUrl));
      setEventMedia([]);
      setEventForm((p) => ({
        ...p,
        title: "",
        customCategory: "",
        startsAt: "",
        endsAt: "",
        dateLabel: "",
        venue: "",
        campusLocation: "",
        directions: "",
        description: "",
        registrationInstructions: "",
        registrationUrl: "",
      }));
    } else if (activeTab === "service") {
      setServiceForm((p) => ({ ...p, title: "", customCategory: "", customLocation: "", priceText: "", description: "" }));
    } else if (activeTab === "business") {
      businessMedia.forEach((m) => m?.previewUrl && URL.revokeObjectURL(m.previewUrl));
      setBusinessMedia([]);
      setBusinessForm((p) => ({
        ...p,
        name: "",
        customType: "",
        customLocation: "",
        address: "",
        contactPhone: "",
        contactEmail: "",
        openingHours: "",
        priceRange: "",
        specialty: "",
        description: "",
      }));
    } else if (activeTab === "opportunity") {
      opportunityPhotos.forEach((p) => {
        if (p?.previewUrl) URL.revokeObjectURL(p.previewUrl);
      });
      setOpportunityPhotos([]);
      setOpportunityForm((p) => ({
        ...p,
        title: "",
        customType: "",
        sourceName: "",
        customLocation: "",
        benefitText: "",
        deadline: "",
        eligibility: "",
        officialUrl: "",
        description: "",
      }));
    } else if (activeTab === "blog") {
      blogMedia.forEach((m) => m?.previewUrl && URL.revokeObjectURL(m.previewUrl));
      setBlogMedia([]);
      setBlogForm((p) => ({
        ...p,
        title: "",
        customCategory: "",
        excerpt: "",
        content: "",
      }));
    } else if (activeTab === "accommodation") {
      accomMedia.forEach((m) => m?.previewUrl && URL.revokeObjectURL(m.previewUrl));
      setAccomMedia([]);
      setAccomForm((p) => ({ ...p, title: "", customLocation: "", priceNgn: "", area: "", description: "" }));
    } else if (activeTab === "lost-found") {
      if (lfPhoto?.previewUrl) URL.revokeObjectURL(lfPhoto.previewUrl);
      setLfPhoto(null);
      setLfForm((p) => ({ ...p, title: "", customLocation: "", areaDetail: "", description: "", contactInstructions: "" }));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        {editingEventId ? (
          <EventsBackButton href="/dashboard/events" label="Back to My Events" />
        ) : (
          <Link
            href="/dashboard"
            aria-label="Back to Dashboard"
            className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-white/[0.12] bg-forest-900/90 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-brand-500/40 hover:text-white"
          >
            <ArrowLeftIcon className="h-4 w-4 shrink-0" />
            <span>Back to Dashboard</span>
          </Link>
        )}
      </div>
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
          Community Publishing
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
          Publish to MOUAU Connect
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          Create a live Event, Service, Accommodation, Business, Opportunity,
          Blog article, or Lost & Found alert for MOUAU and Umudike.
        </p>
      </div>

      {/* Type Switcher */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setActiveTab(tab.key);
              setError("");
              setPublishedLink(null);
            }}
            className={`shrink-0 rounded-lg px-4 py-2 text-xs font-medium transition ${
              activeTab === tab.key
                ? "bg-brand-600 text-white"
                : "border border-white/[0.08] bg-forest-900/80 text-slate-300 hover:text-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {publishedLink && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-500/35 bg-brand-600/15 p-4 text-xs">
          <span className="inline-flex items-center gap-2 font-semibold text-brand-300">
            <CheckCircleIcon className="h-4 w-4" />
            <span>&ldquo;{publishedLink.title}&rdquo; is now live!</span>
          </span>
          <Link href={publishedLink.href} className="btn-primary py-1.5">
            View Live Listing →
          </Link>
        </div>
      )}

      <form onSubmit={handleSubmit} className="surface-panel space-y-4 p-6" noValidate>
        {((activeTab === "event" && IS_EVENT_PUBLISHING_PAID) ||
          (activeTab === "accommodation" && IS_ACCOMMODATION_PUBLISHING_PAID)) && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs ${
              planStatus.isFreePromoActive
                ? "border-emerald-500/30 bg-emerald-600/10 text-emerald-200"
                : "border-amber-500/30 bg-amber-500/10 text-amber-200"
            }`}
          >
            {planStatus.isFreePromoActive ? (
              <p>
                <strong>Free for {planStatus.freeMonths} Month:</strong> Publish Accommodation for
                free until <strong>{planStatus.promoEndDateLabel}</strong> ({planStatus.daysRemaining}{" "}
                day{planStatus.daysRemaining === 1 ? "" : "s"} left). After 1 month, a ₦
                {ACCOMMODATION_PUBLISH_FEE_NGN.toLocaleString()} publishing fee applies.
              </p>
            ) : (
              <p>
                Your <strong>1-month free plan</strong> has ended. Publishing Accommodation now
                costs <strong>₦{ACCOMMODATION_PUBLISH_FEE_NGN.toLocaleString()}</strong>.
              </p>
            )}
          </div>
        )}

        {activeTab === "event" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Event Title <span className="text-rose-400">*</span>
                </label>
                <input
                  required
                  value={eventForm.title}
                  onChange={(e) => setEventForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. MOUAU Tech & Builders Meetup"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Category
                </label>
                <select
                  required
                  value={eventForm.category}
                  onChange={(e) => setEventForm((p) => ({ ...p, category: e.target.value }))}
                  className={INPUT_CLASS}
                >
                  {EVENT_CATS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                {eventForm.category === "Other" && (
                  <input
                    value={eventForm.customCategory}
                    onChange={(e) =>
                      setEventForm((p) => ({ ...p, customCategory: e.target.value }))
                    }
                    placeholder="Type your custom category (e.g. Sports Tournament)"
                    className={`${INPUT_CLASS} mt-2`}
                  />
                )}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="event-starts-at"
                  className="mb-1.5 block text-xs font-medium text-slate-300"
                >
                  Start Date &amp; Time <span className="text-rose-400">*</span>
                </label>
                <input
                  id="event-starts-at"
                  type="datetime-local"
                  required
                  value={eventForm.startsAt}
                  onChange={(e) =>
                    setEventForm((p) => ({ ...p, startsAt: e.target.value }))
                  }
                  className={INPUT_CLASS}
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Used to keep upcoming events active and archive them after they pass.
                </p>
              </div>
              <p className="self-end pb-1 text-[11px] text-slate-500">Date and time are shown in Nigeria time.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="event-ends-at" className="mb-1.5 block text-xs font-medium text-slate-300">End Date &amp; Time (Optional)</label>
                <input id="event-ends-at" type="datetime-local" value={eventForm.endsAt} onChange={(e) => setEventForm((p) => ({ ...p, endsAt: e.target.value }))} className={INPUT_CLASS} />
                <p className="mt-1 text-[11px] text-slate-500">For events with a known finish time, including multi-day events.</p>
              </div>
              <div>
                <label htmlFor="event-entry-fee" className="mb-1.5 block text-xs font-medium text-slate-300">Entry Fee</label>
                <input id="event-entry-fee" required value={eventForm.entryFee} onChange={(e) => setEventForm((p) => ({ ...p, entryFee: e.target.value }))} placeholder="Free or ₦5,000 (Regular) / ₦15,000 (VIP)" className={INPUT_CLASS} />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Venue <span className="text-rose-400">*</span>
                </label>
                  <input
                  required
                  value={eventForm.venue}
                  onChange={(e) => setEventForm((p) => ({ ...p, venue: e.target.value }))}
                  placeholder="e.g. Anyim Pius Auditorium"
                  className={INPUT_CLASS}
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Location
              </label>
              <input
                required
                type="text"
                value={eventForm.campusLocation}
                onChange={(e) => setEventForm((p) => ({ ...p, campusLocation: e.target.value }))}
                placeholder="Type event location (e.g. MOUAU Main Gate, Umudike)"
                className={INPUT_CLASS}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {["MOUAU, Umudike", "Remote", "Hybrid (Online and Physical)"].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setEventForm((p) => ({ ...p, campusLocation: preset }))}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                      eventForm.campusLocation === preset
                        ? "border-brand-500 bg-brand-600/20 text-brand-300"
                        : "border-white/[0.1] bg-forest-950/60 text-slate-300 hover:border-brand-500/40"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Directions (Optional)</label>
              <input value={eventForm.directions} onChange={(e) => setEventForm((p) => ({ ...p, directions: e.target.value }))} placeholder="Nearby landmark or directions" className={INPUT_CLASS} />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Event Photos &amp; Videos (Optional — multiple photos, max 4 videos)
              </label>
              <input
                ref={eventMediaInputRef}
                type="file"
                accept="image/*,video/*"
                multiple
                onChange={handlePickEventMedia}
                className="sr-only"
              />
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => eventMediaInputRef.current?.click()}
                  className="btn-secondary px-4 py-2 text-xs"
                >
                  + Add Photos or Videos
                </button>
                <span className="text-[11px] text-slate-400">
                  Photos: {eventMedia.filter((m) => m.kind === "image").length} · Videos:{" "}
                  {eventMedia.filter((m) => m.kind === "video").length}/{MAX_EVENT_VIDEOS}
                </span>
              </div>
              {eventMedia.length > 0 && (
                <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                  {eventMedia.map((m) => (
                    <div
                      key={m.id}
                      className="relative overflow-hidden rounded-xl border border-white/[0.1] bg-black"
                    >
                      {m.kind === "video" ? (
                        <video
                          src={m.previewUrl}
                          muted
                          playsInline
                          className="h-24 w-full object-cover"
                        />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={m.previewUrl}
                          alt="Event preview"
                          className="h-24 w-full object-cover"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => removeEventMediaItem(m.id)}
                        aria-label="Remove media"
                        className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/75 text-xs text-white hover:bg-rose-600"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Event Description <span className="text-rose-400">*</span>
              </label>
              <p className="mb-2 text-xs leading-relaxed text-slate-400">
                Explain what the event is about, who should attend, and what people can expect. Include useful details such as activities, requirements, or what to bring.
              </p>
              <textarea
                required
                minLength={10}
                rows={3}
                value={eventForm.description}
                onChange={(e) => setEventForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Example: A networking evening for MOUAU students interested in technology, with short talks, introductions, and time to meet other builders. Open to students from every department."
                className={INPUT_CLASS}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">Registration Instructions (Optional)</label>
                <textarea rows={2} value={eventForm.registrationInstructions} onChange={(e) => setEventForm((p) => ({ ...p, registrationInstructions: e.target.value }))} placeholder="How attendees should register" className={INPUT_CLASS} />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">Registration Link (Optional)</label>
                <input type="url" value={eventForm.registrationUrl} onChange={(e) => setEventForm((p) => ({ ...p, registrationUrl: e.target.value }))} placeholder="https://..." className={INPUT_CLASS} />
              </div>
            </div>
          </>
        )}

        {activeTab === "service" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Service Title <span className="text-rose-400">*</span>
                </label>
                <input
                  value={serviceForm.title}
                  onChange={(e) => setServiceForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. Fast Laptop Screen & Battery Repair"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Category
                </label>
                <select
                  value={serviceForm.category}
                  onChange={(e) => setServiceForm((p) => ({ ...p, category: e.target.value }))}
                  className={INPUT_CLASS}
                >
                  {SERVICE_CATS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                {serviceForm.category === "Other" && (
                  <input
                    value={serviceForm.customCategory}
                    onChange={(e) => setServiceForm((p) => ({ ...p, customCategory: e.target.value }))}
                    placeholder="Type your service category *"
                    className={`${INPUT_CLASS} mt-2`}
                  />
                )}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Pricing
                </label>
                <input
                  value={serviceForm.priceText}
                  onChange={(e) => setServiceForm((p) => ({ ...p, priceText: e.target.value }))}
                  onBlur={() =>
                    setServiceForm((p) => ({
                      ...p,
                      priceText: p.priceText.trim() ? formatNairaText(p.priceText, "") : "",
                    }))
                  }
                  placeholder="e.g. 10,000 or Starting from ₦5,000"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Location
                </label>
                <select
                  value={serviceForm.campusLocation}
                  onChange={(e) => setServiceForm((p) => ({ ...p, campusLocation: e.target.value }))}
                  className={INPUT_CLASS}
                >
                  {PUBLISH_LOCATIONS.map((loc) => (
                    <option key={loc} value={loc}>{loc}</option>
                  ))}
                </select>
                {serviceForm.campusLocation === "Other" && (
                  <input
                    value={serviceForm.customLocation}
                    onChange={(e) => setServiceForm((p) => ({ ...p, customLocation: e.target.value }))}
                    placeholder="Type your location (e.g. Lagos, Owerri) *"
                    className={`${INPUT_CLASS} mt-2`}
                  />
                )}
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Service Description <span className="text-rose-400">*</span>
              </label>
              <textarea
                rows={3}
                value={serviceForm.description}
                onChange={(e) => setServiceForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Describe your experience, turnaround time, and how clients can reach you…"
                className={INPUT_CLASS}
              />
            </div>
          </>
        )}

        {activeTab === "accommodation" && (
          <>
            {!hasAccommodationPermission && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-100">
                <p className="font-semibold text-white">
                  Verification Required to Publish Accommodation
                </p>
                <p className="mt-1 leading-relaxed text-slate-200">
                  Only administrator-approved Accommodation Agents or Property Owners / Landlords can publish accommodation listings on MOUAU Connect. Everyone can still browse listings freely.
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2 text-[11px]">
                  <span className="rounded-full border border-white/15 bg-black/25 px-2.5 py-0.5">
                    Agent Status:{" "}
                    <strong>
                      {ROLE_APPLICATION_STATUS_META[agentStatus]?.label || "Not Applied"}
                    </strong>
                  </span>
                  <span className="rounded-full border border-white/15 bg-black/25 px-2.5 py-0.5">
                    Property Owner Status:{" "}
                    <strong>
                      {ROLE_APPLICATION_STATUS_META[ownerStatus]?.label || "Not Applied"}
                    </strong>
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link
                    href="/dashboard/account?apply=accommodation_agent#roles"
                    className="btn-primary py-1.5 text-xs"
                  >
                    Apply as Accommodation Agent
                  </Link>
                  <Link
                    href="/dashboard/account?apply=property_owner#roles"
                    className="btn-secondary py-1.5 text-xs"
                  >
                    Apply as Property Owner / Landlord
                  </Link>
                </div>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Listing Title <span className="text-rose-400">*</span>
                </label>
                <input
                  value={accomForm.title}
                  onChange={(e) => setAccomForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. Clean Self-Con Near MOUAU Main Gate"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Listing Type
                </label>
                <select
                  value={accomForm.listingType}
                  onChange={(e) => setAccomForm((p) => ({ ...p, listingType: e.target.value }))}
                  className={INPUT_CLASS}
                >
                  {ACCOM_TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Business Phone / WhatsApp
                </label>
                <input
                  type="tel"
                  value={businessForm.contactPhone}
                  onChange={(e) => setBusinessForm((p) => ({ ...p, contactPhone: e.target.value }))}
                  placeholder="e.g. 0801 234 5678"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Business Email
                </label>
                <input
                  type="email"
                  value={businessForm.contactEmail}
                  onChange={(e) => setBusinessForm((p) => ({ ...p, contactEmail: e.target.value }))}
                  placeholder="e.g. orders@yourbusiness.com"
                  className={INPUT_CLASS}
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Rent / Share (₦)
                </label>
                <input
                  type="number"
                  min="0"
                  value={accomForm.priceNgn}
                  onChange={(e) => setAccomForm((p) => ({ ...p, priceNgn: e.target.value }))}
                  placeholder="e.g. 180000"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Period
                </label>
                <input
                  value={accomForm.pricePeriod}
                  onChange={(e) => setAccomForm((p) => ({ ...p, pricePeriod: e.target.value }))}
                  placeholder="per year"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Specific Area <span className="text-rose-400">*</span>
                </label>
                <input
                  value={accomForm.area}
                  onChange={(e) => setAccomForm((p) => ({ ...p, area: e.target.value }))}
                  placeholder="e.g. Ndoro / Ahiaeke"
                  className={INPUT_CLASS}
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Location
              </label>
              <select
                value={accomForm.campusLocation}
                onChange={(e) => setAccomForm((p) => ({ ...p, campusLocation: e.target.value }))}
                className={INPUT_CLASS}
              >
                {PUBLISH_LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>{loc}</option>
                ))}
              </select>
              {accomForm.campusLocation === "Other" && (
                <input
                  value={accomForm.customLocation}
                  onChange={(e) => setAccomForm((p) => ({ ...p, customLocation: e.target.value }))}
                  placeholder="Type your location *"
                  className={`${INPUT_CLASS} mt-2`}
                />
              )}
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Description <span className="text-rose-400">*</span>
              </label>
              <textarea
                rows={3}
                value={accomForm.description}
                onChange={(e) => setAccomForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Water, electricity, distance to campus, security, roommate preferences…"
                className={INPUT_CLASS}
              />
            </div>

            <MediaGalleryPickerField
              title="Room / Lodge Photos & Short Videos (Optional)"
              subtitle="Add up to 10 items total (e.g. photos of the room, bathroom, compound, and up to 2 short video tours)."
              items={accomMedia}
              onAddFiles={(files) => addGalleryMediaFiles(files, accomMedia, setAccomMedia)}
              onRemoveItem={(id) => removeGalleryMediaItem(id, setAccomMedia)}
              onOpenCamera={() => setCameraTarget("accommodation")}
            />
          </>
        )}

        {activeTab === "business" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Business Name <span className="text-rose-400">*</span>
                </label>
                <input
                  value={businessForm.name}
                  onChange={(e) => setBusinessForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Chidi Grill & Shawarma Spot"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Business Category
                </label>
                <select
                  value={businessForm.businessType}
                  onChange={(e) => setBusinessForm((p) => ({ ...p, businessType: e.target.value }))}
                  className={INPUT_CLASS}
                >
                  {BUSINESS_CATS.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
                {businessForm.businessType === "Other" && (
                  <input
                    value={businessForm.customType}
                    onChange={(e) => setBusinessForm((p) => ({ ...p, customType: e.target.value }))}
                    placeholder="Type your business category *"
                    className={`${INPUT_CLASS} mt-2`}
                  />
                )}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Address / Spot <span className="text-rose-400">*</span>
                </label>
                <input
                  value={businessForm.address}
                  onChange={(e) => setBusinessForm((p) => ({ ...p, address: e.target.value }))}
                  placeholder="e.g. Opposite MOUAU Main Gate, Umudike"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Location
                </label>
                <select
                  value={businessForm.campusLocation}
                  onChange={(e) => setBusinessForm((p) => ({ ...p, campusLocation: e.target.value }))}
                  className={INPUT_CLASS}
                >
                  {PUBLISH_LOCATIONS.map((loc) => (
                    <option key={loc} value={loc}>{loc}</option>
                  ))}
                </select>
                {businessForm.campusLocation === "Other" && (
                  <input
                    value={businessForm.customLocation}
                    onChange={(e) => setBusinessForm((p) => ({ ...p, customLocation: e.target.value }))}
                    placeholder="Type your location *"
                    className={`${INPUT_CLASS} mt-2`}
                  />
                )}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Business Phone / WhatsApp
                </label>
                <input
                  type="tel"
                  value={businessForm.contactPhone}
                  onChange={(e) => setBusinessForm((p) => ({ ...p, contactPhone: e.target.value }))}
                  placeholder="e.g. 0801 234 5678"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Business Email
                </label>
                <input
                  type="email"
                  value={businessForm.contactEmail}
                  onChange={(e) => setBusinessForm((p) => ({ ...p, contactEmail: e.target.value }))}
                  placeholder="e.g. orders@yourbusiness.com"
                  className={INPUT_CLASS}
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Opening Hours
                </label>
                <input
                  value={businessForm.openingHours}
                  onChange={(e) => setBusinessForm((p) => ({ ...p, openingHours: e.target.value }))}
                  placeholder="e.g. Mon–Sat · 8am – 9pm"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Price Range
                </label>
                <input
                  value={businessForm.priceRange}
                  onChange={(e) => setBusinessForm((p) => ({ ...p, priceRange: e.target.value }))}
                  placeholder="e.g. ₦1,500 – ₦8,000"
                  className={INPUT_CLASS}
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Highlights / Specialty
              </label>
              <textarea
                rows={4}
                value={businessForm.specialty}
                onChange={(e) => setBusinessForm((p) => ({ ...p, specialty: e.target.value }))}
                placeholder={"Press Enter after each item to add another line, e.g.\n• Jollof Rice & Grilled Chicken\n• Shawarma & Small Chops\n• Fast Campus Delivery"}
                className={`${INPUT_CLASS} min-h-[104px] resize-y`}
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Press Enter after each item to display your highlights as a list.
              </p>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Business Description <span className="text-rose-400">*</span>
              </label>
              <textarea
                rows={3}
                value={businessForm.description}
                onChange={(e) => setBusinessForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Tell customers about your food, products, services, and how to order…"
                className={INPUT_CLASS}
              />
            </div>

            <MediaGalleryPickerField
              title="Restaurant / Business Photos & Short Videos (Optional)"
              subtitle="Add up to 10 items total (e.g. 10 photos, 9 photos + 1 video, or 8 photos + 2 short videos). Multiple uploads play as a swipeable slideshow."
              items={businessMedia}
              onAddFiles={(files) => addGalleryMediaFiles(files, businessMedia, setBusinessMedia)}
              onRemoveItem={(id) => removeGalleryMediaItem(id, setBusinessMedia)}
              onOpenCamera={() => setCameraTarget("business")}
            />
          </>
        )}

        {activeTab === "opportunity" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Opportunity Title <span className="text-rose-400">*</span>
                </label>
                <input
                  value={opportunityForm.title}
                  onChange={(e) => setOpportunityForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. NNPC / Chevron Undergraduate Scholarship 2026"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Opportunity Type
                </label>
                <select
                  value={opportunityForm.opportunityType}
                  onChange={(e) => setOpportunityForm((p) => ({ ...p, opportunityType: e.target.value }))}
                  className={INPUT_CLASS}
                >
                  {OPPORTUNITY_CATS.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
                {opportunityForm.opportunityType === "Other" && (
                  <input
                    value={opportunityForm.customType}
                    onChange={(e) => setOpportunityForm((p) => ({ ...p, customType: e.target.value }))}
                    placeholder="Type opportunity category *"
                    className={`${INPUT_CLASS} mt-2`}
                  />
                )}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Organisation / Source <span className="text-rose-400">*</span>
                </label>
                <input
                  value={opportunityForm.sourceName}
                  onChange={(e) => setOpportunityForm((p) => ({ ...p, sourceName: e.target.value }))}
                  placeholder="e.g. MTN Foundation / Google"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Application Deadline <span className="text-rose-400">*</span>
                </label>
                <input
                  value={opportunityForm.deadline}
                  onChange={(e) => setOpportunityForm((p) => ({ ...p, deadline: e.target.value }))}
                  placeholder="e.g. 30 Nov 2026 or Ongoing"
                  className={INPUT_CLASS}
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Award / Benefit <span className="text-rose-400">*</span>
              </label>
              <textarea
                rows={3}
                value={opportunityForm.benefitText}
                onChange={(e) => setOpportunityForm((p) => ({ ...p, benefitText: e.target.value }))}
                placeholder={"Press Enter after each benefit to list them on separate lines, e.g.\n• Practical industry experience\n• Hands-on technical mentorship\n• Monthly stipend"}
                className={`${INPUT_CLASS} min-h-[84px] resize-y`}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Eligibility Requirements <span className="text-rose-400">*</span>
              </label>
              <textarea
                rows={3}
                value={opportunityForm.eligibility}
                onChange={(e) => setOpportunityForm((p) => ({ ...p, eligibility: e.target.value }))}
                placeholder={"Press Enter after each requirement to list them on separate lines, e.g.\n- Must be a current 200L–400L student\n- Available for the duration of the programme"}
                className={`${INPUT_CLASS} min-h-[84px] resize-y`}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Location
                </label>
                <select
                  value={opportunityForm.campusLocation}
                  onChange={(e) => setOpportunityForm((p) => ({ ...p, campusLocation: e.target.value }))}
                  className={INPUT_CLASS}
                >
                  {PUBLISH_LOCATIONS.map((loc) => (
                    <option key={loc} value={loc}>{loc}</option>
                  ))}
                </select>
                {opportunityForm.campusLocation === "Other" && (
                  <input
                    value={opportunityForm.customLocation}
                    onChange={(e) => setOpportunityForm((p) => ({ ...p, customLocation: e.target.value }))}
                    placeholder="Type opportunity location (e.g. Lagos, Abuja, Nationwide) *"
                    className={`${INPUT_CLASS} mt-2`}
                  />
                )}
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Official Application Link (Optional)
                </label>
                <input
                  value={opportunityForm.officialUrl}
                  onChange={(e) => setOpportunityForm((p) => ({ ...p, officialUrl: e.target.value }))}
                  placeholder="https://apply.example.com"
                  className={INPUT_CLASS}
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Full Details & How to Apply <span className="text-rose-400">*</span>
              </label>
              <textarea
                rows={4}
                value={opportunityForm.description}
                onChange={(e) => setOpportunityForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Press Enter to add multiple lines. List all required documents, selection stages, and tips for applicants…"
                className={`${INPUT_CLASS} min-h-[100px] resize-y`}
              />
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-forest-950/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-white">
                    Opportunity Flyers / Images (Optional, up to {MAX_OPPORTUNITY_IMAGES})
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Add flyers, programme banners, or posters so applicants can view image samples ({opportunityPhotos.length}/{MAX_OPPORTUNITY_IMAGES} added, JPG/PNG/WebP max 5MB each).
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <label
                  className={`btn-secondary px-3 py-2 text-xs ${
                    opportunityPhotos.length >= MAX_OPPORTUNITY_IMAGES
                      ? "pointer-events-none opacity-50"
                      : "cursor-pointer"
                  }`}
                >
                  <UploadIcon className="h-3.5 w-3.5" />
                  <span>
                    {opportunityPhotos.length >= MAX_OPPORTUNITY_IMAGES
                      ? `Limit Reached (${MAX_OPPORTUNITY_IMAGES}/${MAX_OPPORTUNITY_IMAGES})`
                      : `Add Images (${opportunityPhotos.length}/${MAX_OPPORTUNITY_IMAGES})`}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    disabled={opportunityPhotos.length >= MAX_OPPORTUNITY_IMAGES}
                    className="hidden"
                    onChange={(e) => {
                      addOpportunityPhotos(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
                <button
                  type="button"
                  disabled={opportunityPhotos.length >= MAX_OPPORTUNITY_IMAGES}
                  onClick={() => setCameraTarget("opportunity")}
                  className="btn-secondary px-3 py-2 text-xs disabled:opacity-50"
                >
                  <span>Take Photo</span>
                </button>
              </div>

              {opportunityPhotos.length > 0 && (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {opportunityPhotos.map((photoItem, index) => (
                    <div
                      key={photoItem.id}
                      className="relative overflow-hidden rounded-xl border border-white/[0.1] bg-forest-900"
                    >
                      <img
                        src={photoItem.previewUrl}
                        alt={`Opportunity sample ${index + 1}`}
                        className="h-28 w-full object-cover"
                      />
                      <span className="absolute left-2 top-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        {index === 0 ? "Cover" : `#${index + 1}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeOpportunityPhoto(photoItem.id)}
                        aria-label={`Remove image ${index + 1}`}
                        className="absolute right-2 top-2 rounded-full bg-black/75 p-1 text-white hover:bg-rose-600"
                      >
                        <CloseIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === "blog" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Article Headline <span className="text-rose-400">*</span>
                </label>
                <input
                  value={blogForm.title}
                  onChange={(e) => setBlogForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. Top 5 Quiet Study Spots Around MOUAU & Umudike"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Category
                </label>
                <select
                  value={blogForm.category}
                  onChange={(e) => setBlogForm((p) => ({ ...p, category: e.target.value }))}
                  className={INPUT_CLASS}
                >
                  {BLOG_CATS.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
                {blogForm.category === "Other" && (
                  <input
                    value={blogForm.customCategory}
                    onChange={(e) => setBlogForm((p) => ({ ...p, customCategory: e.target.value }))}
                    placeholder="Type your blog category *"
                    className={`${INPUT_CLASS} mt-2`}
                  />
                )}
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Short Summary / Excerpt (Optional)
              </label>
              <input
                value={blogForm.excerpt}
                onChange={(e) => setBlogForm((p) => ({ ...p, excerpt: e.target.value }))}
                placeholder="A 1–2 sentence hook (leave blank to auto-generate from your article)"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Article Content <span className="text-rose-400">*</span>
              </label>
              <textarea
                rows={7}
                value={blogForm.content}
                onChange={(e) => setBlogForm((p) => ({ ...p, content: e.target.value }))}
                placeholder="Write your full story, guide, review, or campus gist here…"
                className={INPUT_CLASS}
              />
            </div>

            <MediaGalleryPickerField
              title="Article Photos & Short Videos (Optional)"
              subtitle="Upload up to 10 items total (max 2 short videos + 8 photos, or 9 photos + 1 video, or 10 photos). Readers see an interactive swipeable slideshow."
              items={blogMedia}
              onAddFiles={(files) => addGalleryMediaFiles(files, blogMedia, setBlogMedia)}
              onRemoveItem={(id) => removeGalleryMediaItem(id, setBlogMedia)}
              onOpenCamera={() => setCameraTarget("blog")}
            />
          </>
        )}

        {activeTab === "lost-found" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Report Type
                </label>
                <select
                  value={lfForm.itemStatus}
                  onChange={(e) => setLfForm((p) => ({ ...p, itemStatus: e.target.value }))}
                  className={INPUT_CLASS}
                >
                  <option value="LOST">LOST Item</option>
                  <option value="FOUND">FOUND Item</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Item Name <span className="text-rose-400">*</span>
                </label>
                <input
                  value={lfForm.title}
                  onChange={(e) => setLfForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. Student ID card (do not include a name or ID number)"
                  className={INPUT_CLASS}
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Where was it lost/found? <span className="text-rose-400">*</span>
                </label>
                <input
                  value={lfForm.areaDetail}
                  onChange={(e) => setLfForm((p) => ({ ...p, areaDetail: e.target.value }))}
                  placeholder="e.g. Near SUB Complex / Main Library"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Location Area
                </label>
                <select
                  value={lfForm.campusLocation}
                  onChange={(e) => setLfForm((p) => ({ ...p, campusLocation: e.target.value }))}
                  className={INPUT_CLASS}
                >
                  {PUBLISH_LOCATIONS.map((loc) => (
                    <option key={loc} value={loc}>{loc}</option>
                  ))}
                </select>
                {lfForm.campusLocation === "Other" && (
                  <input
                    value={lfForm.customLocation}
                    onChange={(e) => setLfForm((p) => ({ ...p, customLocation: e.target.value }))}
                    placeholder="Type location area *"
                    className={`${INPUT_CLASS} mt-2`}
                  />
                )}
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Contact / Pickup Instructions <span className="text-rose-400">*</span>
              </label>
              <input
                value={lfForm.contactInstructions}
                onChange={(e) => setLfForm((p) => ({ ...p, contactInstructions: e.target.value }))}
                placeholder="e.g. Message me on MOUAU Connect or check Security Post at Main Gate"
                className={INPUT_CLASS}
              />
            </div>
            <p role="note" className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] p-3 text-xs leading-relaxed text-slate-300">
              Protect your information: do not include card or student ID numbers, private phone numbers, home addresses, passwords, or photos of sensitive documents. Arrange handovers through a safe public place or an official campus collection point.
            </p>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Extra Details
              </label>
              <textarea
                rows={2}
                value={lfForm.description}
                onChange={(e) => setLfForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Color, distinguishing marks, or time it was lost/found…"
                className={INPUT_CLASS}
              />
            </div>

            <PhotoPickerField
              title="Item Photo (Optional)"
              subtitle="Upload a picture of the item or snap it directly with your camera so owners can identify it easily (no sensitive ID card numbers)."
              photo={lfPhoto}
              onChangePhoto={setLfPhoto}
              onOpenCamera={() => setCameraTarget("lost-found")}
              altText="Lost or found item preview"
            />
          </>
        )}

        {cameraTarget && (
          <LostFoundCameraModal
            onClose={() => setCameraTarget(null)}
            onCapture={(file) => {
              if (!file) return;
              if (cameraTarget === "opportunity") {
                addOpportunityPhotos([file]);
                return;
              }
              if (cameraTarget === "business") {
                addGalleryMediaFiles([file], businessMedia, setBusinessMedia);
                return;
              }
              if (cameraTarget === "accommodation") {
                addGalleryMediaFiles([file], accomMedia, setAccomMedia);
                return;
              }
              if (cameraTarget === "blog") {
                addGalleryMediaFiles([file], blogMedia, setBlogMedia);
                return;
              }
              const next = { file, previewUrl: URL.createObjectURL(file) };
              if (lfPhoto?.previewUrl) URL.revokeObjectURL(lfPhoto.previewUrl);
              setLfPhoto(next);
            }}
          />
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
          >
            <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex justify-end border-t border-white/[0.06] pt-4">
          <button
            type="submit"
            disabled={
              submitting ||
              (activeTab === "accommodation" && !hasAccommodationPermission)
            }
            className="btn-primary px-6 disabled:opacity-50"
          >
            {submitting
              ? editingEventId
                ? "Saving…"
                : "Publishing…"
              : editingEventId
              ? "Save Event Changes"
              : !planStatus.isFreePromoActive &&
                ((activeTab === "event" && IS_EVENT_PUBLISHING_PAID) ||
                  (activeTab === "accommodation" && IS_ACCOMMODATION_PUBLISHING_PAID))
              ? `Pay ₦${(activeTab === "event"
                  ? EVENT_PUBLISH_FEE_NGN
                  : ACCOMMODATION_PUBLISH_FEE_NGN
                ).toLocaleString()} & Publish`
              : "Publish Live"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function DashboardPublishPage() {
  return (
    <Suspense
      fallback={
        <div className="surface-panel p-6 text-xs text-slate-400">
          Loading publisher…
        </div>
      }
    >
      <PublishHubContent />
    </Suspense>
  );
}
