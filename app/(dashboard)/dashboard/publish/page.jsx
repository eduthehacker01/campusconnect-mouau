"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  publishEventListing,
  publishServiceListing,
  publishAccommodationListing,
  publishLostFoundListing,
} from "@/lib/data/publishingClient";
import { USER_LOCATIONS } from "@/lib/constants/accountCategories";
import { INPUT_CLASS } from "@/lib/utils/format";
import { AlertIcon, CheckCircleIcon } from "@/components/ui/Icons";

const TABS = [
  { key: "event", label: "Event" },
  { key: "service", label: "Service" },
  { key: "accommodation", label: "Accommodation" },
  { key: "lost-found", label: "Lost & Found" },
];

const EVENT_CATS = [
  "Social & Awards",
  "Tech Conference",
  "Departmental Event",
  "Fellowship & Faith",
];
const SERVICE_CATS = [
  "Website Development",
  "Laundry",
  "Hairdressing & Makeup",
  "Private Tutoring",
  "Phone & Laptop Repairs",
];
const ACCOM_TYPES = [
  "Room",
  "Hostel",
  "Self-Contained",
  "Shared Apartment",
  "Roommate Needed",
];

function PublishHubContent() {
  const searchParams = useSearchParams();
  const { user, profile, showToast } = useAuthGate();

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
    startsAt: "",
    dateLabel: "",
    venue: "",
    campusLocation: USER_LOCATIONS[0],
    entryFee: "Free",
    description: "",
  });

  const [serviceForm, setServiceForm] = useState({
    title: "",
    category: SERVICE_CATS[0],
    campusLocation: USER_LOCATIONS[0],
    priceText: "",
    description: "",
  });

  const [accomForm, setAccomForm] = useState({
    title: "",
    listingType: ACCOM_TYPES[0],
    priceNgn: "",
    pricePeriod: "per year",
    campusLocation: USER_LOCATIONS[0],
    area: "",
    description: "",
  });

  const [lfForm, setLfForm] = useState({
    itemStatus: "LOST",
    title: "",
    campusLocation: USER_LOCATIONS[0],
    areaDetail: "",
    description: "",
    contactInstructions: "",
  });

  useEffect(() => {
    const t = searchParams.get("type");
    if (t && TABS.some((tab) => tab.key === t)) {
      setActiveTab(t);
    }
  }, [searchParams]);

  const displayName =
    profile?.full_name || user?.user_metadata?.full_name || "MOUAU Member";
  const isVerified = profile?.kyc_status === "approved";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setPublishedLink(null);
    if (!user?.id) return;

    setSubmitting(true);
    let result = { item: null, error: "Unsupported type" };
    let href = "/";

    if (activeTab === "event") {
      result = await publishEventListing({
        userId: user.id,
        organiserName: displayName,
        ...eventForm,
      });
      href = `/events/${result.item?.slug || ""}`;
    } else if (activeTab === "service") {
      result = await publishServiceListing({
        userId: user.id,
        providerName: displayName,
        providerVerified: isVerified,
        ...serviceForm,
      });
      href = `/services/${result.item?.slug || ""}`;
    } else if (activeTab === "accommodation") {
      result = await publishAccommodationListing({
        userId: user.id,
        listerName: displayName,
        listerVerified: isVerified,
        ...accomForm,
      });
      href = `/accommodation/${result.item?.slug || ""}`;
    } else if (activeTab === "lost-found") {
      result = await publishLostFoundListing({
        userId: user.id,
        ...lfForm,
      });
      href = `/lost-and-found/${result.item?.slug || ""}`;
    }

    setSubmitting(false);
    if (result.error) {
      setError(result.error);
      return;
    }

    setPublishedLink({ href, title: result.item?.title || "Your listing" });
    showToast("Published live on MOUAU Connect!");

    if (activeTab === "event") {
      setEventForm((p) => ({
        ...p,
        title: "",
        startsAt: "",
        dateLabel: "",
        venue: "",
        description: "",
      }));
    } else if (activeTab === "service") {
      setServiceForm((p) => ({ ...p, title: "", priceText: "", description: "" }));
    } else if (activeTab === "accommodation") {
      setAccomForm((p) => ({ ...p, title: "", priceNgn: "", area: "", description: "" }));
    } else if (activeTab === "lost-found") {
      setLfForm((p) => ({ ...p, title: "", areaDetail: "", description: "", contactInstructions: "" }));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
          Community Publishing
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
          Publish to MOUAU Connect
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          Create a live Event, Service, Accommodation listing, or Lost & Found
          alert for MOUAU and Umudike.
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
        {activeTab === "event" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Event Title <span className="text-rose-400">*</span>
                </label>
                <input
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
                  value={eventForm.category}
                  onChange={(e) => setEventForm((p) => ({ ...p, category: e.target.value }))}
                  className={INPUT_CLASS}
                >
                  {EVENT_CATS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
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
              <div>
                <label
                  htmlFor="event-date-label"
                  className="mb-1.5 block text-xs font-medium text-slate-300"
                >
                  Display Label (Optional)
                </label>
                <input
                  id="event-date-label"
                  value={eventForm.dateLabel}
                  onChange={(e) =>
                    setEventForm((p) => ({ ...p, dateLabel: e.target.value }))
                  }
                  placeholder="Auto-formatted if left blank"
                  className={INPUT_CLASS}
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Venue <span className="text-rose-400">*</span>
                </label>
                <input
                  value={eventForm.venue}
                  onChange={(e) => setEventForm((p) => ({ ...p, venue: e.target.value }))}
                  placeholder="e.g. Anyim Pius Auditorium"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Entry Fee
                </label>
                <input
                  value={eventForm.entryFee}
                  onChange={(e) => setEventForm((p) => ({ ...p, entryFee: e.target.value }))}
                  placeholder="Free or ₦1,500"
                  className={INPUT_CLASS}
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Location
              </label>
              <select
                value={eventForm.campusLocation}
                onChange={(e) => setEventForm((p) => ({ ...p, campusLocation: e.target.value }))}
                className={INPUT_CLASS}
              >
                {USER_LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>{loc}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Event Description <span className="text-rose-400">*</span>
              </label>
              <textarea
                rows={3}
                value={eventForm.description}
                onChange={(e) => setEventForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Share what attendees should expect…"
                className={INPUT_CLASS}
              />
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
                  placeholder="e.g. Starting from ₦5,000"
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
                  {USER_LOCATIONS.map((loc) => (
                    <option key={loc} value={loc}>{loc}</option>
                  ))}
                </select>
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
                  placeholder="e.g. 82 Bus Stop / Ndoro"
                  className={INPUT_CLASS}
                />
              </div>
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
                  placeholder="e.g. MOUAU Student ID Card (COLPAS)"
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
                  {USER_LOCATIONS.map((loc) => (
                    <option key={loc} value={loc}>{loc}</option>
                  ))}
                </select>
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
          </>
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
          <button type="submit" disabled={submitting} className="btn-primary px-6">
            {submitting ? "Publishing…" : "Publish Live"}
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
