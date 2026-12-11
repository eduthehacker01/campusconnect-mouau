"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";

function formatSlugLabel(slug = "") {
  return String(slug)
    .replace(/-[a-z0-9]{4,6}$/i, "")
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}
import { SellerStarRating } from "@/components/marketplace/SellerStarRating";
import {
  deleteSellerReview,
  fetchSellerReviews,
  submitSellerReview,
} from "@/lib/data/marketplaceClient";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import { INPUT_CLASS, formatDateShort, initials } from "@/lib/utils/format";
import { computeSellerReviewSummary, getSellerKey } from "@/lib/utils/sellerRating";
import { StarIcon } from "@/components/ui/Icons";

export function SellerReviewsSection({
  item,
  initialReviews = [],
  redirectHref = "",
  onCountChange,
}) {
  const { isAuthenticated, user, profile, openAuthPrompt, showToast } =
    useAuthGate();

  const sellerKey = useMemo(() => getSellerKey(item), [item]);
  const [reviews, setReviews] = useState(
    Array.isArray(initialReviews) ? initialReviews : []
  );

  const myExistingReview = useMemo(
    () =>
      user?.id
        ? reviews.find((r) => r.reviewer_id === user.id) || null
        : null,
    [reviews, user?.id]
  );

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [reviewScope, setReviewScope] = useState("all"); // all | listing

  const isOwnListing = Boolean(
    user?.id && item?.seller_id && user.id === item.seller_id
  );
  const { count, averageRating } = useMemo(
    () => computeSellerReviewSummary(reviews),
    [reviews]
  );

  const refreshReviews = async () => {
    const { reviews: latest } = await fetchSellerReviews(sellerKey);
    setReviews(latest);
    onCountChange?.(latest.length);
  };

  const handleOpenEdit = () => {
    setRating(
      Number(myExistingReview?.rating) >= 1 && Number(myExistingReview?.rating) <= 5
        ? Number(myExistingReview.rating)
        : 5
    );
    setComment(myExistingReview?.comment || "");
    setEditing(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isAuthenticated || !user?.id) {
      const targetNext =
        redirectHref ||
        (item.slug
          ? `/marketplace/${item.slug}#seller-reviews`
          : item.seller_username
            ? `/people/${item.seller_username}`
            : "/marketplace");
      openAuthPrompt({
        title: `Review ${item.seller_name}`,
        message:
          "Log in or create a free account to leave a marketplace review for this seller.",
        nextUrl: sanitizeNextUrl(targetNext, "/marketplace"),
      });
      return;
    }
    if (isOwnListing) {
      showToast("You cannot review your own seller account.");
      return;
    }

    setSubmitting(true);
    const { error } = await submitSellerReview({
      sellerKey,
      sellerId: item.seller_id || null,
      sellerName: item.seller_name || "MOUAU Seller",
      listingSlug: item.slug,
      reviewerId: user.id,
      reviewerName:
        profile?.full_name ||
        user.user_metadata?.full_name ||
        user.email?.split("@")[0] ||
        "MOUAU Buyer",
      rating,
      comment,
    });
    setSubmitting(false);

    if (error) {
      showToast(error);
      return;
    }

    setComment("");
    setEditing(false);
    await refreshReviews();
    showToast(myExistingReview ? "Review updated!" : "Seller review posted!");
  };

  const handleDelete = async () => {
    if (!myExistingReview?.id || !user?.id) return;
    setDeleting(true);
    const { error } = await deleteSellerReview(myExistingReview.id, user.id);
    setDeleting(false);
    if (error) {
      showToast(error);
      return;
    }
    setComment("");
    setEditing(false);
    await refreshReviews();
    showToast("Your review was removed.");
  };

  return (
    <section
      id="seller-reviews"
      className="surface-panel space-y-5 p-6 sm:p-8"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.08] pb-5">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-400">
            Seller Reviews &amp; Ratings
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Feedback for{" "}
            <span className="font-medium text-slate-200">{item.seller_name}</span>{" "}
            across their Marketplace listings
          </p>
          <div className="mt-2">
            <SellerStarRating count={count} averageRating={averageRating} />
          </div>
        </div>

        {item.slug && reviews.length > 0 && (
          <div className="inline-flex rounded-lg border border-white/[0.08] bg-forest-950/70 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setReviewScope("all")}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                reviewScope === "all"
                  ? "bg-brand-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              All Seller Reviews ({reviews.length})
            </button>
            <button
              type="button"
              onClick={() => setReviewScope("listing")}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                reviewScope === "listing"
                  ? "bg-brand-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              This Listing ({reviews.filter((r) => r.listing_slug === item.slug).length})
            </button>
          </div>
        )}
      </div>

      {/* Review Form / Prompt */}
      <div className="rounded-xl border border-white/[0.08] bg-forest-950/60 p-4">
        {isOwnListing ? (
          <p className="text-xs text-slate-400">
            You are viewing your own listing. Other campus buyers can leave a
            review here after dealing with you.
          </p>
        ) : myExistingReview && !editing ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold text-brand-300">
                Your Review for {item.seller_name}
              </p>
              {Number(myExistingReview.rating) >= 1 && (
                <div className="mt-1 flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <StarIcon
                      key={s}
                      className={`h-3.5 w-3.5 ${
                        s <= Number(myExistingReview.rating)
                          ? "fill-amber-400 text-amber-400"
                          : "text-slate-600"
                      }`}
                    />
                  ))}
                </div>
              )}
              <p className="mt-1 text-xs text-slate-300">
                &ldquo;{myExistingReview.comment}&rdquo;
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={handleOpenEdit}
                className="btn-secondary px-3 py-1.5 text-xs"
              >
                Edit Review
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="btn-danger px-3 py-1.5 text-xs"
              >
                {deleting ? "Removing…" : "Delete"}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="seller-review-comment"
                className="flex items-center gap-1.5 text-xs font-semibold text-white"
              >
                <StarIcon className="h-3.5 w-3.5 text-amber-400" />
                <span>
                  {editing
                    ? `Update your review for ${item.seller_name}`
                    : `Give ${item.seller_name} a review`}
                </span>
              </label>
              {editing && (
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="text-[11px] text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-slate-400">
                Your Rating:
              </span>
              <div
                role="radiogroup"
                aria-label="Seller rating out of 5 stars"
                className="inline-flex items-center gap-1"
              >
                {[1, 2, 3, 4, 5].map((star) => {
                  const selected = star <= rating;
                  return (
                    <button
                      key={star}
                      type="button"
                      role="radio"
                      aria-checked={rating === star}
                      aria-label={`${star} ${star === 1 ? "star" : "stars"}`}
                      onClick={() => setRating(star)}
                      className="rounded p-1 transition hover:scale-110 active:scale-95"
                    >
                      <StarIcon
                        className={`h-4 w-4 ${
                          selected
                            ? "fill-amber-400 text-amber-400"
                            : "text-slate-600 hover:text-slate-400"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
              <span className="text-[11px] font-semibold tabular-nums text-amber-300">
                {rating}/5
              </span>
            </div>

            <textarea
              id="seller-review-comment"
              rows={3}
              maxLength={500}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share your experience buying from this seller (communication, item condition, meetup reliability)…"
              className={`${INPUT_CLASS} resize-y text-xs`}
            />

            <div className="flex flex-wrap items-center justify-end gap-2">
              {isAuthenticated ? (
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary px-4 py-2 text-xs"
                >
                  {submitting
                    ? "Submitting…"
                    : editing
                      ? "Save Review"
                      : "Submit Review"}
                </button>
              ) : (
                <button
                  type="submit"
                  className="btn-primary px-4 py-2 text-xs"
                >
                  Log in to Give a Review
                </button>
              )}
            </div>
          </form>
        )}
      </div>

      {/* Reviews List */}
      {(() => {
        const displayedReviews =
          reviewScope === "listing" && item.slug
            ? reviews.filter((r) => r.listing_slug === item.slug)
            : reviews;

        if (displayedReviews.length === 0) {
          return (
            <p className="py-4 text-center text-xs text-slate-400">
              {reviewScope === "listing"
                ? "No reviews submitted directly from this product page yet."
                : `No buyer reviews yet for ${item.seller_name}. Be the first to leave a review!`}
            </p>
          );
        }

        return (
          <ul className="space-y-3">
            {displayedReviews.map((rev) => (
              <li
                key={rev.id}
                className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-brand-500/30 bg-brand-600/20 text-[11px] font-bold text-brand-300">
                      {initials(rev.reviewer_name)}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-semibold text-white">
                          {rev.reviewer_name}
                        </p>
                        {Number(rev.rating) >= 1 && (
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-amber-300">
                            <StarIcon className="h-3 w-3 fill-amber-400 text-amber-400" />
                            <span>{Number(rev.rating)}.0</span>
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {formatDateShort(rev.updated_at || rev.created_at)}
                      </p>
                    </div>
                  </div>
                  {rev.listing_slug && (
                    <Link
                      href={`/marketplace/${rev.listing_slug}`}
                      className="max-w-full truncate rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-0.5 text-[10px] text-slate-300 transition hover:border-brand-500/40 hover:text-brand-300"
                    >
                      Reviewed on:{" "}
                      {rev.listing_slug === item.slug
                        ? item.title
                        : formatSlugLabel(rev.listing_slug)}
                    </Link>
                  )}
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                  {rev.comment}
                </p>
              </li>
            ))}
          </ul>
        );
      })()}
    </section>
  );
}
