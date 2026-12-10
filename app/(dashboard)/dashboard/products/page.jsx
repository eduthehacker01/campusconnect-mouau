"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  publishProductListing,
  updateProductListing,
  fetchOwnProducts,
  updateProductStatus,
  deleteProductListing,
} from "@/lib/data/marketplaceClient";
import { USER_LOCATIONS } from "@/lib/constants/accountCategories";
import { formatNaira, INPUT_CLASS } from "@/lib/utils/format";
import { Badge } from "@/components/ui/Badge";
import { AlertIcon, PlusIcon, UploadIcon } from "@/components/ui/Icons";

const CATEGORIES = [
  "Electronics",
  "Furniture",
  "Home Appliances",
  "Books",
  "Fashion",
  "Food",
  "Beauty",
  "Other",
];

const CONDITIONS = ["Brand New", "Fairly Used", "Used", "Other"];
const PRODUCT_LOCATIONS = [...USER_LOCATIONS, "Other"];

function ProductsManagerContent() {
  const searchParams = useSearchParams();
  const { user, profile, showToast } = useAuthGate();

  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(searchParams.get("new") === "1");
  const [editingListing, setEditingListing] = useState(null);

  const [form, setForm] = useState({
    title: "",
    category: CATEGORIES[0],
    customCategory: "",
    condition: CONDITIONS[1],
    customCondition: "",
    priceNgn: "",
    campusLocation: USER_LOCATIONS[0],
    customLocation: "",
    description: "",
  });
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState("");

  const resetFormState = () => {
    setForm({
      title: "",
      category: CATEGORIES[0],
      customCategory: "",
      condition: CONDITIONS[1],
      customCondition: "",
      priceNgn: "",
      campusLocation: USER_LOCATIONS[0],
      customLocation: "",
      description: "",
    });
    setEditingListing(null);
    setImageFile(null);
    setImagePreview(null);
    setError("");
  };

  const handleStartNew = () => {
    if (showForm && !editingListing) {
      setShowForm(false);
      return;
    }
    resetFormState();
    setShowForm(true);
  };

  const handleStartEdit = (item) => {
    setEditingListing(item);
    const hasCat = CATEGORIES.slice(0, -1).includes(item.category);
    const hasCond = CONDITIONS.slice(0, -1).includes(item.condition);
    const hasLoc = USER_LOCATIONS.includes(item.campus_location);
    setForm({
      title: item.title || "",
      category: hasCat ? item.category : item.category ? "Other" : CATEGORIES[0],
      customCategory: hasCat ? "" : item.category || "",
      condition: hasCond ? item.condition : item.condition ? "Other" : CONDITIONS[1],
      customCondition: hasCond ? "" : item.condition || "",
      priceNgn: item.price_ngn !== undefined && item.price_ngn !== null ? String(item.price_ngn) : "",
      campusLocation: hasLoc ? item.campus_location : item.campus_location ? "Other" : USER_LOCATIONS[0],
      customLocation: hasLoc ? "" : item.campus_location || "",
      description: item.description || "",
    });
    const existingThumb =
      Array.isArray(item.image_urls) && item.image_urls.length > 0
        ? item.image_urls[0]
        : null;
    setImageFile(null);
    setImagePreview(existingThumb);
    setError("");
    setShowForm(true);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  useEffect(() => {
    if (searchParams.get("new") === "1") setShowForm(true);
  }, [searchParams]);

  useEffect(() => {
    let mounted = true;
    if (!user?.id) return;
    fetchOwnProducts(user.id).then((rows) => {
      if (!mounted) return;
      setListings(rows);
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const handleImagePick = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Product photo must be JPG, PNG, or WebP.");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setError("Product photo must be smaller than 3MB.");
      return;
    }
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      setImagePreview(reader.result);
      setError("");
    };
    reader.readAsDataURL(file);
  };

  const handlePublish = async (e) => {
    e.preventDefault();
    setError("");
    if (!user?.id) return;

    const resolvedCategory =
      form.category === "Other" ? form.customCategory.trim() : form.category;
    const resolvedCondition =
      form.condition === "Other" ? form.customCondition.trim() : form.condition;
    const resolvedLocation =
      form.campusLocation === "Other"
        ? form.customLocation.trim()
        : form.campusLocation;

    if (form.category === "Other" && resolvedCategory.length < 2) {
      setError("Please enter your custom product category.");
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

    setPublishing(true);

    if (editingListing) {
      const { item, error: updErr } = await updateProductListing({
        listingId: editingListing.id,
        userId: user.id,
        title: form.title,
        category: resolvedCategory,
        condition: resolvedCondition,
        priceNgn: form.priceNgn,
        campusLocation: resolvedLocation,
        description: form.description,
        imageFile,
        existingImageUrls: editingListing.image_urls || [],
      });
      setPublishing(false);

      if (updErr) {
        setError(updErr);
        return;
      }

      setListings((prev) =>
        prev.map((l) => (l.id === editingListing.id ? item : l))
      );
      resetFormState();
      setShowForm(false);
      showToast("Product listing updated.");
      return;
    }

    const { item, error: pubErr } = await publishProductListing({
      userId: user.id,
      sellerName:
        profile?.full_name || user?.user_metadata?.full_name || "MOUAU Seller",
      sellerUsername: profile?.username || user?.user_metadata?.username || null,
      sellerVerified: profile?.kyc_status === "approved",
      title: form.title,
      category: resolvedCategory,
      condition: resolvedCondition,
      priceNgn: form.priceNgn,
      campusLocation: resolvedLocation,
      description: form.description,
      imageFile,
    });
    setPublishing(false);

    if (pubErr) {
      setError(pubErr);
      return;
    }

    setListings((prev) => [item, ...prev]);
    resetFormState();
    setShowForm(false);
    showToast("Product published to MOUAU Connect Marketplace!");
  };

  const handleStatusToggle = async (item) => {
    if (!user?.id) return;
    const nextStatus = item.status === "sold" ? "published" : "sold";
    const { error: err } = await updateProductStatus(item.id, user.id, nextStatus);
    if (err) {
      showToast(err);
      return;
    }
    setListings((prev) =>
      prev.map((l) => (l.id === item.id ? { ...l, status: nextStatus } : l))
    );
    showToast(
      nextStatus === "sold" ? "Marked as sold." : "Listing relisted publicly."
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
    if (editingListing?.id === itemId) {
      resetFormState();
      setShowForm(false);
    }
    showToast("Listing deleted.");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
            Campus Commerce
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
            My Products
          </h1>
        </div>
        <button
          type="button"
          onClick={handleStartNew}
          className="btn-primary"
        >
          <PlusIcon className="h-3.5 w-3.5" />
          <span>
            {showForm && !editingListing ? "Close Form" : "Publish New Product"}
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
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-white">
              {editingListing
                ? `Edit Listing: ${editingListing.title}`
                : "Publish a Marketplace Listing"}
            </h2>
            {editingListing && (
              <Badge variant="gold">Editing</Badge>
            )}
          </div>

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
                onChange={(e) =>
                  setForm((p) => ({ ...p, title: e.target.value }))
                }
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
                onChange={(e) =>
                  setForm((p) => ({ ...p, priceNgn: e.target.value }))
                }
                placeholder="e.g. 185000"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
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
                onChange={(e) =>
                  setForm((p) => ({ ...p, category: e.target.value }))
                }
                className={INPUT_CLASS}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              {form.category === "Other" && (
                <input
                  value={form.customCategory}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, customCategory: e.target.value }))
                  }
                  placeholder="Type your custom category"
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
                onChange={(e) =>
                  setForm((p) => ({ ...p, condition: e.target.value }))
                }
                className={INPUT_CLASS}
              >
                {CONDITIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              {form.condition === "Other" && (
                <input
                  value={form.customCondition}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, customCondition: e.target.value }))
                  }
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
                onChange={(e) =>
                  setForm((p) => ({ ...p, campusLocation: e.target.value }))
                }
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
                  onChange={(e) =>
                    setForm((p) => ({ ...p, customLocation: e.target.value }))
                  }
                  placeholder="Type your location (e.g. Lagos)"
                  className={`${INPUT_CLASS} mt-2`}
                />
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="prod-desc"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Description <span className="text-rose-400">*</span>
            </label>
            <textarea
              id="prod-desc"
              rows={3}
              maxLength={1000}
              value={form.description}
              onChange={(e) =>
                setForm((p) => ({ ...p, description: e.target.value }))
              }
              placeholder="Include key specs, condition details, and preferred meetup spot around MOUAU or Umudike…"
              className={INPUT_CLASS}
            />
          </div>

          {/* Product Photo Upload */}
          <div>
            <p className="mb-1.5 text-xs font-medium text-slate-300">
              Product Photo (Optional)
            </p>
            <div className="flex items-center gap-3">
              {imagePreview ? (
                <img
                  src={imagePreview}
                  alt="Product preview"
                  className="h-16 w-16 rounded-lg border border-white/15 object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-lg border border-dashed border-white/15 bg-white/[0.03] text-slate-400">
                  <UploadIcon className="h-4 w-4" />
                </div>
              )}
              <label className="btn-secondary cursor-pointer py-2">
                <span>{imageFile ? "Change Photo" : "Upload Photo"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImagePick}
                  className="sr-only"
                />
              </label>
              <span className="text-[11px] text-slate-500">
                JPG, PNG, WebP · max 3MB
              </span>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
            >
              <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-white/[0.06] pt-4">
            <button
              type="button"
              onClick={() => {
                resetFormState();
                setShowForm(false);
              }}
              className="btn-secondary"
            >
              Cancel
            </button>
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
                ? "Save Changes"
                : "Publish Product"}
            </button>
          </div>
        </form>
      )}

      {/* Seller Listings */}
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
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {listings.map((item) => {
            const thumb =
              Array.isArray(item.image_urls) && item.image_urls.length > 0
                ? item.image_urls[0]
                : null;
            return (
            <article
              key={item.id}
              className="surface-panel flex flex-col justify-between overflow-hidden"
            >
              <div>
                {thumb && (
                  <img
                    src={thumb}
                    alt={item.title}
                    className="h-40 w-full border-b border-white/[0.06] object-cover"
                  />
                )}
                <div className="p-5 pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="brand">{item.category}</Badge>
                    <Badge variant={item.status === "sold" ? "gold" : "verified"}>
                      {item.status}
                    </Badge>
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
                <button
                  type="button"
                  onClick={() => handleStatusToggle(item)}
                  className="btn-secondary px-3 py-1.5"
                >
                  {item.status === "sold" ? "Relist" : "Mark Sold"}
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  className="btn-danger ml-auto px-3 py-1.5"
                >
                  Delete
                </button>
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
