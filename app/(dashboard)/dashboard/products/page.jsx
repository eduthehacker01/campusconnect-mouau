"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { MarketplaceBackButton } from "@/components/marketplace/MarketplaceBackButton";
import {
  publishProductListing,
  updateProductListing,
  fetchOwnProducts,
  fetchMarketplaceQuota,
  startMarketplaceFeeCheckout,
  updateProductStatus,
  deleteProductListing,
} from "@/lib/data/marketplaceClient";
import { USER_LOCATIONS } from "@/lib/constants/accountCategories";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import {
  FREE_MARKETPLACE_LISTINGS,
  MARKETPLACE_LISTING_FEE_NGN,
  MAX_PRODUCT_IMAGES,
  MARKETPLACE_PRODUCT_CATEGORIES,
  extractProductMedia,
  resolveMarketplaceCategory,
} from "@/lib/constants/marketplace";
import { formatNaira, INPUT_CLASS } from "@/lib/utils/format";
import { Badge } from "@/components/ui/Badge";
import { AlertIcon, CloseIcon, PlusIcon, UploadIcon } from "@/components/ui/Icons";

const CATEGORIES = MARKETPLACE_PRODUCT_CATEGORIES;

const CONDITIONS = [
  { value: "Brand New", label: "Brand New (New)" },
  { value: "Fairly Used", label: "Fairly Used" },
  { value: "Used", label: "Used" },
  { value: "Consumable", label: "Consumable" },
  { value: "Other", label: "Other" },
];
const CONDITION_VALUES = CONDITIONS.map((c) => c.value);
const PRODUCT_LOCATIONS = [...USER_LOCATIONS, "Other"];

const STATUS_META = {
  published: { label: "Active", variant: "verified" },
  sold: { label: "Sold", variant: "gold" },
  draft: { label: "Draft", variant: "subtle" },
  pending: { label: "Pending Review", variant: "gold" },
  rejected: { label: "Rejected", variant: "subtle" },
  archived: { label: "Archived", variant: "subtle" },
};

function ProductsManagerContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, profile, showToast } = useAuthGate();

  const fromParam = sanitizeNextUrl(searchParams.get("from") || "", "");
  const editSlugParam = (searchParams.get("edit") || "").trim();
  const autoOpenedEditRef = useRef("");

  const [listings, setListings] = useState([]);
  const [quota, setQuota] = useState({
    usedSlots: 0,
    freeLimit: FREE_MARKETPLACE_LISTINGS,
    freeRemaining: FREE_MARKETPLACE_LISTINGS,
    creditsRemaining: 0,
    requiresPayment: false,
  });
  const [loading, setLoading] = useState(true);
  const submittingRef = useRef(false);
  const [showForm, setShowForm] = useState(
    searchParams.get("new") === "1" || Boolean(editSlugParam)
  );
  const [editingListing, setEditingListing] = useState(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [previewMode, setPreviewMode] = useState(false);

  const [form, setForm] = useState({
    title: "",
    category: CATEGORIES[0],
    customCategory: "",
    condition: CONDITIONS[1].value,
    customCondition: "",
    priceNgn: "",
    isNegotiable: false,
    campusLocation: USER_LOCATIONS[0],
    customLocation: "",
    pickupSpot: "Main Gate",
    description: "",
  });
  const [photoItems, setPhotoItems] = useState([]);
  const [videoItem, setVideoItem] = useState(null);
  const [isDirty, setIsDirty] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState("");
  const [error, setError] = useState("");

  const resetFormState = () => {
    setForm({
      title: "",
      category: CATEGORIES[0],
      customCategory: "",
      condition: CONDITIONS[1].value,
      customCondition: "",
      priceNgn: "",
      isNegotiable: false,
      campusLocation: USER_LOCATIONS[0],
      customLocation: "",
      pickupSpot: "Main Gate",
      description: "",
    });
    setEditingListing(null);
    photoItems.forEach((p) => {
      if (!p.isExisting && p.previewUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(p.previewUrl);
      }
    });
    if (videoItem && !videoItem.isExisting && videoItem.previewUrl?.startsWith("blob:")) {
      URL.revokeObjectURL(videoItem.previewUrl);
    }
    setPhotoItems([]);
    setVideoItem(null);
    setIsDirty(false);
    setPreviewMode(false);
    setUploadProgress("");
    setError("");
  };

  const handleStartNew = () => {
    if (showForm && !editingListing) {
      if (isDirty && typeof window !== "undefined" && !window.confirm("Discard your unsaved product draft?")) {
        return;
      }
      resetFormState();
      setShowForm(false);
      return;
    }
    if (isDirty && typeof window !== "undefined" && !window.confirm("Discard unsaved changes?")) {
      return;
    }
    resetFormState();
    setShowForm(true);
  };

  const handleStartEdit = (item) => {
    setEditingListing(item);
    const resolvedCat = resolveMarketplaceCategory(item);
    const hasCat = CATEGORIES.slice(0, -1).includes(resolvedCat);
    const hasCond = CONDITION_VALUES.slice(0, -1).includes(item.condition);
    const hasLoc = USER_LOCATIONS.includes(item.campus_location);
    setForm({
      title: item.title || "",
      category: hasCat ? resolvedCat : "Others",
      customCategory: hasCat || resolvedCat === "Others" ? "" : resolvedCat || "",
      condition: hasCond ? item.condition : item.condition ? "Other" : CONDITIONS[1].value,
      customCondition: hasCond ? "" : item.condition || "",
      priceNgn: item.price_ngn !== undefined && item.price_ngn !== null ? String(item.price_ngn) : "",
      isNegotiable: Boolean(item.is_negotiable),
      campusLocation: hasLoc ? item.campus_location : item.campus_location ? "Other" : USER_LOCATIONS[0],
      customLocation: hasLoc ? "" : item.campus_location || "",
      pickupSpot: item.pickup_spot || "Main Gate",
      description: item.description || "",
    });
    const { images, videoUrl } = extractProductMedia(item);
    setPhotoItems(
      images.map((url, idx) => ({
        id: `existing-${idx}-${url}`,
        previewUrl: url,
        file: null,
        isExisting: true,
      }))
    );
    setVideoItem(
      videoUrl
        ? { previewUrl: videoUrl, file: null, isExisting: true }
        : null
    );
    setIsDirty(false);
    setPreviewMode(false);
    setUploadProgress("");
    setError("");
    setShowForm(true);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  useEffect(() => {
    if (searchParams.get("new") === "1") {
      setShowForm(true);
    }
  }, [searchParams]);

  const refreshListingsAndQuota = async (uid) => {
    if (!uid) return;
    const [rows, q] = await Promise.all([
      fetchOwnProducts(uid),
      fetchMarketplaceQuota(uid),
    ]);
    setListings(rows);
    setQuota(q);
  };

  useEffect(() => {
    let mounted = true;
    if (!user?.id) return;
    Promise.all([
      fetchOwnProducts(user.id),
      fetchMarketplaceQuota(user.id),
    ]).then(([rows, q]) => {
      if (!mounted) return;
      setListings(rows);
      setQuota(q);
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, [user?.id]);

  useEffect(() => {
    if (!editSlugParam || loading || listings.length === 0) return;
    if (autoOpenedEditRef.current === editSlugParam) return;
    const match = listings.find((l) => l.slug === editSlugParam);
    if (match) {
      autoOpenedEditRef.current = editSlugParam;
      handleStartEdit(match);
    }
  }, [editSlugParam, loading, listings]);

  useEffect(() => {
    if (!showForm || !isDirty || publishing) return;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [showForm, isDirty, publishing]);

  const handleImagesPick = (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = "";
    if (picked.length === 0) return;

    const remainingSlots = MAX_PRODUCT_IMAGES - photoItems.length;
    if (remainingSlots <= 0) {
      setError(`You can attach up to ${MAX_PRODUCT_IMAGES} product photos.`);
      return;
    }

    const nextItems = [];
    for (const file of picked.slice(0, remainingSlots)) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        setError("Each product photo must be JPG, PNG, or WebP.");
        continue;
      }
      if (file.size > 3 * 1024 * 1024) {
        setError("Each product photo must be smaller than 3MB.");
        continue;
      }
      nextItems.push({
        id: `new-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        previewUrl: URL.createObjectURL(file),
        file,
        isExisting: false,
      });
    }

    if (nextItems.length > 0) {
      setPhotoItems((prev) => [...prev, ...nextItems].slice(0, MAX_PRODUCT_IMAGES));
      setIsDirty(true);
      if (picked.length > remainingSlots) {
        setError(`Only the first ${remainingSlots} photo(s) were added (max ${MAX_PRODUCT_IMAGES}).`);
      } else {
        setError("");
      }
    }
  };

  const handleRemovePhoto = (photoId) => {
    setPhotoItems((prev) => {
      const target = prev.find((p) => p.id === photoId);
      if (target && !target.isExisting && target.previewUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((p) => p.id !== photoId);
    });
    setIsDirty(true);
  };

  const handleMakeCoverPhoto = (photoId) => {
    setPhotoItems((prev) => {
      const idx = prev.findIndex((p) => p.id === photoId);
      if (idx <= 0) return prev;
      const target = prev[idx];
      return [target, ...prev.slice(0, idx), ...prev.slice(idx + 1)];
    });
    setIsDirty(true);
  };

  const handleVideoPick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const mimeOk =
      ["video/mp4", "video/webm", "video/quicktime", "video/x-m4v"].includes(file.type) ||
      /\.(mp4|webm|mov|m4v)$/i.test(file.name || "");
    if (!mimeOk) {
      setError("Product video must be MP4, WebM, or MOV.");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setError("Product video must be smaller than 25MB.");
      return;
    }
    if (videoItem && !videoItem.isExisting && videoItem.previewUrl?.startsWith("blob:")) {
      URL.revokeObjectURL(videoItem.previewUrl);
    }
    setVideoItem({
      previewUrl: URL.createObjectURL(file),
      file,
      isExisting: false,
      name: file.name,
    });
    setIsDirty(true);
    setError("");
  };

  const handleRemoveVideo = () => {
    if (videoItem && !videoItem.isExisting && videoItem.previewUrl?.startsWith("blob:")) {
      URL.revokeObjectURL(videoItem.previewUrl);
    }
    setVideoItem(null);
    setIsDirty(true);
  };

  const resolvedCategory =
    form.category === "Others"
      ? form.customCategory.trim() || "Others"
      : form.category;
  const resolvedCondition =
    form.condition === "Other" ? form.customCondition.trim() : form.condition;
  const resolvedLocation =
    form.campusLocation === "Other"
      ? form.customLocation.trim()
      : form.campusLocation;

  const submitListing = async (targetStatus = "published") => {
    if (submittingRef.current) return;
    setError("");
    if (!user?.id) return;

    if (form.title.trim().length < 3) {
      setError("Product title must be at least 3 characters.");
      return;
    }
    const rawPrice = String(form.priceNgn ?? "").trim();
    if (!rawPrice || Number.isNaN(Number(rawPrice)) || Number(rawPrice) <= 0) {
      setError("Please enter a valid price greater than ₦0.");
      return;
    }
    if (form.condition === "Other" && resolvedCondition.length < 2) {
      setError("Please enter the product condition.");
      return;
    }
    if (form.campusLocation === "Other" && resolvedLocation.length < 2) {
      setError("Please enter the product location.");
      return;
    }
    if (form.description.trim().length < 10) {
      setError("Please add a detailed description (at least 10 characters).");
      return;
    }
    if (!editingListing && targetStatus === "published" && photoItems.length === 0) {
      setError("Please upload at least 1 product photo before publishing.");
      return;
    }

    const consumesQuota =
      targetStatus === "published" &&
      (!editingListing || editingListing.status === "draft");

    submittingRef.current = true;
    setPublishing(true);

    try {
      if (consumesQuota) {
        const latestQuota = await fetchMarketplaceQuota(user.id);
        setQuota(latestQuota);
        if (latestQuota.requiresPayment) {
          setUploadProgress(
            `Opening Paystack for ₦${MARKETPLACE_LISTING_FEE_NGN} listing fee…`
          );
          const payRes = await startMarketplaceFeeCheckout({
            userId: user.id,
            email: user.email,
          });
          if (!payRes.ok) {
            setPublishing(false);
            setUploadProgress("");
            if (!payRes.cancelled) {
              setError(
                payRes.error ||
                  "Payment could not be verified. Your listing was not published."
              );
            }
            return;
          }
          showToast("Payment verified! Publishing your listing…");
        }
      }

      setUploadProgress("Preparing upload…");

      const retainedExistingUrls = photoItems
        .filter((p) => p.isExisting && p.previewUrl)
        .map((p) => p.previewUrl);
      const newImageFiles = photoItems
        .filter((p) => !p.isExisting && p.file)
        .map((p) => p.file);

      if (editingListing) {
        const nextStatus =
          targetStatus === "published" && editingListing.status === "draft"
            ? "published"
            : targetStatus === "draft"
            ? "draft"
            : null;

        const { item, paymentRequired, error: updErr } = await updateProductListing({
          listingId: editingListing.id,
          userId: user.id,
          title: form.title,
          category: resolvedCategory,
          condition: resolvedCondition,
          priceNgn: form.priceNgn,
          isNegotiable: Boolean(form.isNegotiable),
          campusLocation: resolvedLocation,
          pickupSpot: form.pickupSpot,
          description: form.description,
          imageFiles: newImageFiles,
          existingImageUrls: retainedExistingUrls,
          videoFile: videoItem && !videoItem.isExisting ? videoItem.file : null,
          existingVideoUrl: videoItem?.isExisting ? videoItem.previewUrl : null,
          status: nextStatus,
          onProgress: setUploadProgress,
        });
        setPublishing(false);
        setUploadProgress("");

        if (updErr) {
          if (paymentRequired) await refreshListingsAndQuota(user.id);
          setError(updErr);
          return;
        }

        setListings((prev) =>
          prev.map((l) => (l.id === editingListing.id ? item : l))
        );
        await refreshListingsAndQuota(user.id);
        resetFormState();
        setShowForm(false);
        if (editSlugParam) router.replace("/dashboard/products");
        showToast(
          nextStatus === "published"
            ? "Listing published to Marketplace!"
            : "Product listing updated."
        );
        return;
      }

      const { item, paymentRequired, error: pubErr } = await publishProductListing({
        userId: user.id,
        sellerName:
          profile?.full_name || user?.user_metadata?.full_name || "MOUAU Seller",
        sellerUsername: profile?.username || user?.user_metadata?.username || null,
        sellerVerified: profile?.kyc_status === "approved",
        title: form.title,
        category: resolvedCategory,
        condition: resolvedCondition,
        priceNgn: form.priceNgn,
        isNegotiable: Boolean(form.isNegotiable),
        campusLocation: resolvedLocation,
        pickupSpot: form.pickupSpot,
        description: form.description,
        imageFiles: newImageFiles,
        videoFile: videoItem && !videoItem.isExisting ? videoItem.file : null,
        status: targetStatus,
        onProgress: setUploadProgress,
      });
      setPublishing(false);
      setUploadProgress("");

      if (pubErr) {
        if (paymentRequired) await refreshListingsAndQuota(user.id);
        setError(pubErr);
        return;
      }

      setListings((prev) => [item, ...prev]);
      await refreshListingsAndQuota(user.id);
      resetFormState();
      setShowForm(false);
      if (targetStatus === "draft") {
        setStatusFilter("draft");
        showToast("Product saved as draft.");
      } else {
        showToast("Product published to MOUAU Connect Marketplace!");
      }
    } finally {
      submittingRef.current = false;
    }
  };

  const handlePublish = async (e) => {
    e.preventDefault();
    await submitListing("published");
  };

  const handleStatusChange = async (item, nextStatus) => {
    if (!user?.id) return;
    const { error: err } = await updateProductStatus(item.id, user.id, nextStatus);
    if (err) {
      showToast(err);
      return;
    }
    setListings((prev) =>
      prev.map((l) => (l.id === item.id ? { ...l, status: nextStatus } : l))
    );
    showToast(
      nextStatus === "sold"
        ? "Marked as sold."
        : "Listing is now live on Marketplace."
    );
  };

  const handleDelete = async (itemId) => {
    if (!user?.id) return;
    const { error: err } = await deleteProductListing(itemId, user.id);
    if (err) {
      showToast(err);
      return;
    }
    setListings((prev) => prev.filter((l) => l.id !== itemId));
    setConfirmDeleteId(null);
    if (editingListing?.id === itemId) {
      resetFormState();
      setShowForm(false);
    }
    showToast("Listing deleted.");
  };

  const statusTabs = useMemo(() => {
    const activeCount = listings.filter((l) => l.status === "published").length;
    const soldCount = listings.filter((l) => l.status === "sold").length;
    const draftCount = listings.filter((l) => l.status === "draft").length;
    const pendingCount = listings.filter((l) => l.status === "pending").length;
    const rejectedCount = listings.filter(
      (l) => l.status === "rejected" || l.status === "archived"
    ).length;

    const tabs = [
      { key: "all", label: "All", count: listings.length },
      { key: "published", label: "Active", count: activeCount },
      { key: "sold", label: "Sold", count: soldCount },
      { key: "draft", label: "Drafts", count: draftCount },
    ];
    if (pendingCount > 0) {
      tabs.push({ key: "pending", label: "Pending", count: pendingCount });
    }
    if (rejectedCount > 0) {
      tabs.push({ key: "rejected", label: "Rejected", count: rejectedCount });
    }
    return tabs;
  }, [listings]);

  const filteredListings = useMemo(() => {
    if (statusFilter === "all") return listings;
    if (statusFilter === "rejected") {
      return listings.filter(
        (l) => l.status === "rejected" || l.status === "archived"
      );
    }
    return listings.filter((l) => l.status === statusFilter);
  }, [listings, statusFilter]);

  const pageHeading = showForm
    ? editingListing
      ? "Edit Listing"
      : "Create Listing"
    : "Selling · My Listings";

  const handleHeaderBack = () => {
    if (showForm && editingListing) {
      resetFormState();
      setShowForm(false);
      if (editSlugParam) router.replace("/dashboard/products");
      return;
    }
    if (showForm && !editingListing && searchParams.get("new") !== "1" && listings.length > 0) {
      resetFormState();
      setShowForm(false);
      return;
    }
    router.push(fromParam || "/marketplace");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {showForm && editingListing ? (
            <MarketplaceBackButton
              mode="custom"
              onBack={handleHeaderBack}
              confirmMessage={
                isDirty ? "Discard unsaved changes to this listing?" : ""
              }
              ariaLabel="Back to My Listings"
            />
          ) : (
            <MarketplaceBackButton
              mode="to-marketplace"
              explicitHref={fromParam}
              fallbackHref="/marketplace"
              confirmMessage={
                showForm && isDirty ? "Discard your unsaved product draft?" : ""
              }
              ariaLabel="Back to Marketplace"
            />
          )}
          <h1 className="truncate text-xl font-bold tracking-tight text-white sm:text-2xl">
            {pageHeading}
          </h1>
        </div>
        <button
          type="button"
          onClick={handleStartNew}
          className="btn-primary min-h-[38px]"
        >
          <PlusIcon className="h-3.5 w-3.5" />
          <span>
            {showForm && !editingListing ? "Close Form" : "Create New Listing"}
          </span>
        </button>
      </div>

      {/* Publish / Edit Product Form */}
      {showForm && (
        <form
          onSubmit={handlePublish}
          className="surface-panel space-y-4 p-6"
          noValidate
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-white">
              {editingListing
                ? `Edit Listing: ${editingListing.title}`
                : "Publish a Marketplace Listing"}
            </h2>
            {editingListing ? (
              <Badge variant="gold">Editing · No extra fee</Badge>
            ) : quota.freeRemaining > 0 ? (
              <Badge variant="verified">
                Free Listing ({quota.freeLimit - quota.freeRemaining + 1} of {quota.freeLimit})
              </Badge>
            ) : quota.creditsRemaining > 0 ? (
              <Badge variant="brand">
                {quota.creditsRemaining} paid {quota.creditsRemaining === 1 ? "credit" : "credits"} available
              </Badge>
            ) : (
              <Badge variant="gold">
                ₦{MARKETPLACE_LISTING_FEE_NGN} listing fee applies
              </Badge>
            )}
          </div>

          {!editingListing && quota.requiresPayment && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-100">
              You have used your {quota.freeLimit} free Marketplace listings. Publishing an additional listing requires a{" "}
              <strong>₦{MARKETPLACE_LISTING_FEE_NGN.toLocaleString("en-NG")}</strong> one-time listing fee via Paystack (saving as a draft is free).
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="prod-title"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Product Title <span className="text-rose-400">*</span>
              </label>
              <input
                id="prod-title"
                value={form.title}
                onChange={(e) => {
                  setForm((p) => ({ ...p, title: e.target.value }));
                  setIsDirty(true);
                }}
                placeholder="e.g. HP EliteBook 840 G5 (16GB RAM)"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="prod-price"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Price (₦) <span className="text-rose-400">*</span>
              </label>
              <input
                id="prod-price"
                type="number"
                min="0"
                step="100"
                value={form.priceNgn}
                onChange={(e) => {
                  setForm((p) => ({ ...p, priceNgn: e.target.value }));
                  setIsDirty(true);
                }}
                placeholder="e.g. 185000"
                className={INPUT_CLASS}
              />
              <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-300">
                <input
                  type="checkbox"
                  checked={Boolean(form.isNegotiable)}
                  onChange={(e) => {
                    setForm((p) => ({ ...p, isNegotiable: e.target.checked }));
                    setIsDirty(true);
                  }}
                  className="h-3.5 w-3.5 rounded border-white/20 bg-forest-950 text-brand-600 focus:ring-brand-500"
                />
                <span>Price is Negotiable</span>
              </label>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="prod-cat"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Category
              </label>
              <select
                id="prod-cat"
                value={form.category}
                onChange={(e) => {
                  setForm((p) => ({ ...p, category: e.target.value }));
                  setIsDirty(true);
                }}
                className={INPUT_CLASS}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              {form.category === "Others" && (
                <input
                  value={form.customCategory}
                  onChange={(e) => {
                    setForm((p) => ({ ...p, customCategory: e.target.value }));
                    setIsDirty(true);
                  }}
                  placeholder="Optional custom subcategory (leave blank for Others)"
                  className={`${INPUT_CLASS} mt-2`}
                />
              )}
            </div>

            <div>
              <label
                htmlFor="prod-cond"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Condition
              </label>
              <select
                id="prod-cond"
                value={form.condition}
                onChange={(e) => {
                  setForm((p) => ({ ...p, condition: e.target.value }));
                  setIsDirty(true);
                }}
                className={INPUT_CLASS}
              >
                {CONDITIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
              {form.condition === "Other" && (
                <input
                  value={form.customCondition}
                  onChange={(e) => {
                    setForm((p) => ({ ...p, customCondition: e.target.value }));
                    setIsDirty(true);
                  }}
                  placeholder="Type condition (e.g. Like New)"
                  className={`${INPUT_CLASS} mt-2`}
                />
              )}
            </div>

            <div>
              <label
                htmlFor="prod-loc"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Location
              </label>
              <select
                id="prod-loc"
                value={form.campusLocation}
                onChange={(e) => {
                  setForm((p) => ({ ...p, campusLocation: e.target.value }));
                  setIsDirty(true);
                }}
                className={INPUT_CLASS}
              >
                {PRODUCT_LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
              {form.campusLocation === "Other" && (
                <input
                  value={form.customLocation}
                  onChange={(e) => {
                    setForm((p) => ({ ...p, customLocation: e.target.value }));
                    setIsDirty(true);
                  }}
                  placeholder="Type your location (e.g. Lagos)"
                  className={`${INPUT_CLASS} mt-2`}
                />
              )}
            </div>

            <div>
              <label
                htmlFor="prod-pickup"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Campus Pickup Spot
              </label>
              <select
                id="prod-pickup"
                value={form.pickupSpot}
                onChange={(e) => {
                  setForm((p) => ({ ...p, pickupSpot: e.target.value }));
                  setIsDirty(true);
                }}
                className={INPUT_CLASS}
              >
                <option value="Main Gate">Main Gate</option>
                <option value="Library">Library</option>
                <option value="Hostel">Hostel</option>
                <option value="Umudike">Umudike</option>
                <option value="Any Public Campus Spot">Any Public Campus Spot</option>
              </select>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="prod-desc"
                className="block text-xs font-medium text-slate-300"
              >
                Description <span className="text-rose-400">*</span>
              </label>
              <span className="text-[11px] tabular-nums text-slate-500">
                {form.description.length}/1000
              </span>
            </div>
            <textarea
              id="prod-desc"
              rows={5}
              maxLength={1000}
              value={form.description}
              onChange={(e) => {
                setForm((p) => ({ ...p, description: e.target.value }));
                setIsDirty(true);
              }}
              placeholder="Describe exact brand/model specs, measurements or size, condition, defects (if any), and preferred campus/town meetup spot…"
              className={`${INPUT_CLASS} min-h-[130px] resize-y leading-relaxed sm:min-h-[150px]`}
            />
            <p className="mt-1.5 text-[11px] text-slate-400">
              Helpful details build buyer trust: include specifications, dimensions/size, age, battery health, and any flaws.
            </p>
          </div>

          {/* Product Photos (Up to 5) & Optional Video */}
          <div className="space-y-4 rounded-xl border border-white/[0.08] bg-forest-950/50 p-4">
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-200">
                  Product Photos (Up to {MAX_PRODUCT_IMAGES})
                </p>
                <span className="text-[11px] font-medium text-brand-400">
                  {photoItems.length}/{MAX_PRODUCT_IMAGES} added
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                {photoItems.map((photo, index) => (
                  <div
                    key={photo.id}
                    className="group relative aspect-square overflow-hidden rounded-xl border border-white/15 bg-forest-900"
                  >
                    <img
                      src={photo.previewUrl}
                      alt={`Product photo ${index + 1}`}
                      className="h-full w-full object-cover"
                    />
                    {index === 0 ? (
                      <span className="absolute bottom-1.5 left-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-brand-300">
                        Cover
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleMakeCoverPhoto(photo.id)}
                        className="absolute bottom-1.5 left-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-slate-200 transition hover:bg-brand-600 hover:text-white"
                      >
                        Set cover
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemovePhoto(photo.id)}
                      aria-label={`Remove photo ${index + 1}`}
                      className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/75 text-white transition hover:bg-rose-600"
                    >
                      <CloseIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}

                {photoItems.length < MAX_PRODUCT_IMAGES && (
                  <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/20 bg-white/[0.03] p-2 text-center text-slate-400 transition hover:border-brand-500/60 hover:bg-brand-600/10 hover:text-brand-200">
                    <UploadIcon className="h-5 w-5" />
                    <span className="text-[11px] font-medium leading-tight">
                      Add Photo{photoItems.length === 0 ? "s" : ""}
                    </span>
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleImagesPick}
                      className="sr-only"
                    />
                  </label>
                )}
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                JPG, PNG, WebP · max 3MB per photo · First photo appears as cover
              </p>
            </div>

            <div className="border-t border-white/[0.08] pt-3.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-200">
                  Product Video (Optional)
                </p>
                <span className="text-[11px] text-slate-400">
                  MP4, WebM, MOV · max 25MB
                </span>
              </div>

              {videoItem ? (
                <div className="space-y-2.5">
                  <div className="overflow-hidden rounded-xl border border-white/15 bg-black">
                    <video
                      src={videoItem.previewUrl}
                      controls
                      playsInline
                      preload="metadata"
                      className="max-h-56 w-full object-contain"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="btn-secondary cursor-pointer py-1.5 text-xs">
                      <span>Replace Video</span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime,video/x-m4v"
                        onChange={handleVideoPick}
                        className="sr-only"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={handleRemoveVideo}
                      className="btn-danger py-1.5 text-xs"
                    >
                      Remove Video
                    </button>
                  </div>
                </div>
              ) : (
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-white/20 bg-white/[0.03] px-4 py-2.5 text-xs font-medium text-slate-300 transition hover:border-brand-500/60 hover:bg-brand-600/10 hover:text-white">
                  <UploadIcon className="h-4 w-4 text-brand-400" />
                  <span>Upload Product Video (Show buyers the item clearly)</span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,video/x-m4v"
                    onChange={handleVideoPick}
                    className="sr-only"
                  />
                </label>
              )}
            </div>
          </div>

          {publishing && uploadProgress && (
            <div className="space-y-1.5 rounded-lg border border-brand-500/25 bg-brand-600/10 px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-xs font-medium text-brand-200">
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-brand-400 border-t-transparent" />
                <span>{uploadProgress}</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div className="h-full w-2/3 animate-pulse rounded-full bg-brand-500" />
              </div>
            </div>
          )}

          {previewMode && (
            <div className="space-y-3 rounded-xl border border-brand-500/30 bg-forest-950/90 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
                  Listing Preview
                </p>
                <button
                  type="button"
                  onClick={() => setPreviewMode(false)}
                  className="text-xs font-medium text-slate-300 hover:text-white"
                >
                  Edit details
                </button>
              </div>
              <div className="grid gap-4 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  {photoItems[0]?.previewUrl ? (
                    <img
                      src={photoItems[0].previewUrl}
                      alt={form.title || "Listing cover preview"}
                      className="aspect-square w-full rounded-xl border border-white/10 object-cover"
                    />
                  ) : (
                    <div className="flex aspect-square items-center justify-center rounded-xl border border-white/10 bg-forest-900 text-xs text-slate-400">
                      No cover photo selected
                    </div>
                  )}
                </div>
                <div className="space-y-2 sm:col-span-7">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="brand">{resolvedCategory}</Badge>
                    <Badge variant="subtle">{resolvedCondition || "Condition"}</Badge>
                    <Badge variant="subtle">{resolvedLocation || "Location"}</Badge>
                  </div>
                  <h3 className="text-lg font-bold text-white">
                    {form.title.trim() || "Untitled Product"}
                  </h3>
                  <p className="text-xl font-bold tabular-nums text-brand-400">
                    {form.priceNgn !== "" ? formatNaira(Number(form.priceNgn)) : "₦0"}
                  </p>
                  <p className="whitespace-pre-line text-xs leading-relaxed text-slate-300">
                    {form.description.trim() || "Your product description will appear here."}
                  </p>
                </div>
              </div>
            </div>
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

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/[0.06] pt-4">
            <button
              type="button"
              disabled={publishing}
              onClick={() => {
                if (isDirty && typeof window !== "undefined" && !window.confirm("Discard unsaved changes?")) {
                  return;
                }
                resetFormState();
                setShowForm(false);
                if (editSlugParam) router.replace("/dashboard/products");
              }}
              className="btn-secondary mr-auto"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={publishing}
              onClick={() => setPreviewMode((v) => !v)}
              className="btn-secondary"
            >
              {previewMode ? "Hide Preview" : "Preview"}
            </button>
            {(!editingListing || editingListing.status === "draft") && (
              <button
                type="button"
                disabled={publishing}
                onClick={() => submitListing("draft")}
                className="btn-secondary"
              >
                Save Draft
              </button>
            )}
            <button
              type="submit"
              disabled={publishing}
              className="btn-primary px-6"
            >
              {publishing
                ? editingListing
                  ? "Saving…"
                  : "Publishing…"
                : editingListing
                ? editingListing.status === "draft"
                  ? "Publish Draft"
                  : "Save Changes"
                : "Publish Product"}
            </button>
          </div>
        </form>
      )}

      {/* Seller Listings & Status Filter Tabs */}
      {!loading && listings.length > 0 && (
        <div
          role="tablist"
          aria-label="Filter your listings by status"
          className="no-scrollbar flex gap-2 overflow-x-auto pb-1"
        >
          {statusTabs.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab.key)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                  active
                    ? "bg-brand-600 text-white"
                    : "border border-white/[0.08] bg-forest-900/80 text-slate-300 hover:text-white"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-white/[0.06] text-slate-400"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {loading ? (
        <div className="surface-panel p-6 text-xs text-slate-400">
          Loading your listings…
        </div>
      ) : listings.length === 0 ? (
        <div className="surface-panel p-8 text-center">
          <p className="text-sm font-semibold text-white">
            You haven&apos;t listed any products yet
          </p>
          <p className="mt-1.5 text-xs text-slate-400">
            Sell textbooks, gadgets, furniture, or local goods to students and
            residents around MOUAU and Umudike.
          </p>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="btn-primary mt-4"
          >
            Publish Your First Product
          </button>
        </div>
      ) : filteredListings.length === 0 ? (
        <div className="surface-panel p-8 text-center">
          <p className="text-sm font-semibold text-white">
            No {statusFilter} listings yet
          </p>
          <button
            type="button"
            onClick={() => setStatusFilter("all")}
            className="btn-secondary mt-3"
          >
            Show All Listings
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {filteredListings.map((item) => {
            const { images, videoUrl, coverImage } = extractProductMedia(item);
            const meta = STATUS_META[item.status] || {
              label: item.status || "Active",
              variant: "subtle",
            };
            const isConfirmingDelete = confirmDeleteId === item.id;
            return (
            <article
              key={item.id}
              className="surface-panel flex flex-col justify-between overflow-hidden"
            >
              <div>
                {coverImage && (
                  <div className="relative">
                    <img
                      src={coverImage}
                      alt={item.title}
                      className="h-40 w-full border-b border-white/[0.06] object-cover"
                    />
                    {(images.length > 1 || videoUrl) && (
                      <div className="absolute bottom-2 right-2 flex items-center gap-1.5">
                        {images.length > 1 && (
                          <span className="rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-white">
                            {images.length} photos
                          </span>
                        )}
                        {videoUrl && (
                          <span className="rounded bg-brand-600/90 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            ▶ Video
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}
                <div className="p-5 pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="brand">{item.category}</Badge>
                    <Badge variant={meta.variant}>{meta.label}</Badge>
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-white">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-base font-bold tabular-nums text-white">
                    {formatNaira(item.price_ngn)}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {item.condition} · {item.campus_location}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2 border-t border-white/[0.06] px-5 pb-5 pt-3">
                {item.status === "published" && (
                  <Link
                    href={`/marketplace/${item.slug}`}
                    className="btn-secondary px-3 py-1.5"
                  >
                    View Live
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => handleStartEdit(item)}
                  className="btn-secondary px-3 py-1.5"
                >
                  Edit
                </button>
                {(item.status === "published" || item.status === "sold" || item.status === "draft") && (
                  <button
                    type="button"
                    onClick={() =>
                      handleStatusChange(
                        item,
                        item.status === "published" ? "sold" : "published"
                      )
                    }
                    className="btn-secondary px-3 py-1.5"
                  >
                    {item.status === "published"
                      ? "Mark as Sold"
                      : item.status === "draft"
                      ? "Publish"
                      : "Mark Active"}
                  </button>
                )}
                {isConfirmingDelete ? (
                  <div className="ml-auto flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="btn-danger px-2.5 py-1.5"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="btn-ghost px-2.5 py-1.5"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(item.id)}
                    className="btn-danger ml-auto px-3 py-1.5"
                  >
                    Delete
                  </button>
                )}
              </div>
            </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function DashboardProductsPage() {
  return (
    <Suspense
      fallback={
        <div className="surface-panel p-6 text-xs text-slate-400">
          Loading products…
        </div>
      }
    >
      <ProductsManagerContent />
    </Suspense>
  );
}
