"use client";

import { useMemo, useState } from "react";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { SellerStarRating } from "@/components/marketplace/SellerStarRating";
import {
  deleteSellerReview,
  fetchSellerReviews,
  submitSellerReview,
} from "@/lib/data/marketplaceClient";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import { INPUT_CLASS, formatDateShort, initials } from "@/lib/utils/format";
import {
  SELLER_STAR_MILESTONES,
  getSellerKey,
  getSellerStarTier,
} from "@/lib/utils/sellerRating";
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

  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);

  const isOwnListing = Boolean(
    user?.id && item?.seller_id && user.id === item.seller_id
  );
  const { count, stars, nextMilestone, remainingForNext } = getSellerStarTier(
    reviews.length
  );

  const progressPct = nextMilestone
    ? Math.min(100, Math.round((count / nextMilestone) * 100))
    : 100;

  const refreshReviews = async () => {
    const { reviews: latest } = await fetchSellerReviews(sellerKey);
    setReviews(latest);
    onCountChange?.(latest.length);
  };

  const handleOpenEdit = () => {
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
      {/* Header + Tier Progress */}
      <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-400">
            Seller Reviews & Star Rating
          </h2>
          <div className="mt-2">
            <SellerStarRating count={count} showMilestone />
          </div>
          <p className="mt-1.5 text-[11px] text-slate-400">
            Milestone tiers: 30 reviews = 1★ · 60 = 2★ · 90 = 3★ · 120 = 4★ ·
            150+ = 5★
          </p>
        </div>

        <div className="w-full max-w-xs space-y-1.5 rounded-xl border border-white/[0.08] bg-forest-950/70 p-3">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-slate-300">
              {stars === 5
                ? "Top 5★ Seller Tier Reached"
                : `${stars}/5 Stars Earned`}
            </span>
            <span className="tabular-nums font-semibold text-amber-300">
              {nextMilestone ? `${count}/${nextMilestone}` : `${count}+`}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-brand-400 transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="flex justify-between text-[10px] tabular-nums text-slate-500">
            {SELLER_STAR_MILESTONES.map((m) => (
              <span
                key={m}
                className={count >= m ? "font-semibold text-amber-300" : ""}
              >
                {m}
              </span>
            ))}
          </div>
          {nextMilestone && (
            <p className="text-[10px] text-slate-400">
              {remainingForNext} more{" "}
              {remainingForNext === 1 ? "review" : "reviews"} to unlock{" "}
              {stars + 1}★
            </p>
          )}
        </div>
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

            <textarea
              id="seller-review-comment"
              rows={3}
              maxLength={500}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share your experience buying from this seller (communication, item condition, meetup reliability)…"
              className={`${INPUT_CLASS} resize-y text-xs`}
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">
                Each buyer counts toward the seller&apos;s 30 / 60 / 90 / 120 /
                150 review milestones.
              </span>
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
      {reviews.length === 0 ? (
        <p className="py-4 text-center text-xs text-slate-400">
          No buyer reviews yet for {item.seller_name}. Be the first to leave a
          review!
        </p>
      ) : (
        <ul className="space-y-3">
          {reviews.map((rev) => (
            <li
              key={rev.id}
              className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-brand-500/30 bg-brand-600/20 text-[11px] font-bold text-brand-300">
                    {initials(rev.reviewer_name)}
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-white">
                      {rev.reviewer_name}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {formatDateShort(rev.updated_at || rev.created_at)}
                    </p>
                  </div>
                </div>
                {rev.listing_slug && (
                  <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[10px] text-slate-400">
                    Verified Buyer Review
                  </span>
                )}
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                {rev.comment}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
