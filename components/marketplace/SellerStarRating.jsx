import { StarIcon } from "@/components/ui/Icons";
import { getSellerStarTier } from "@/lib/utils/sellerRating";

export function SellerStarRating({
  count = 0,
  averageRating = null,
  compact = false,
}) {
  const reviewCount = Math.max(0, Number(count) || 0);
  const parsedAvg =
    averageRating !== null && averageRating !== undefined
      ? Number(averageRating)
      : null;
  const hasRealAvg =
    Number.isFinite(parsedAvg) && parsedAvg >= 1 && parsedAvg <= 5;
  const stars = hasRealAvg
    ? Math.round(parsedAvg)
    : getSellerStarTier(reviewCount).stars;

  if (reviewCount === 0) {
    return (
      <span
        className={`${compact ? "text-[11px]" : "text-xs"} text-slate-400`}
      >
        No ratings yet
      </span>
    );
  }

  return (
    <div
      className={`inline-flex flex-wrap items-center gap-1.5 ${
        compact ? "text-[11px]" : "text-xs"
      }`}
      title={
        hasRealAvg
          ? `${parsedAvg.toFixed(1)}/5 seller rating (${reviewCount} seller reviews)`
          : `${reviewCount} seller ${reviewCount === 1 ? "review" : "reviews"}`
      }
    >
      {stars > 0 && (
        <span
          className="inline-flex items-center gap-0.5"
          aria-label={`${hasRealAvg ? parsedAvg.toFixed(1) : stars} out of 5 stars`}
        >
          {[1, 2, 3, 4, 5].map((index) => {
            const filled = index <= stars;
            return (
              <StarIcon
                key={index}
                className={`${compact ? "h-3 w-3" : "h-3.5 w-3.5"} ${
                  filled
                    ? "fill-amber-400 text-amber-400"
                    : "text-slate-600"
                }`}
              />
            );
          })}
        </span>
      )}

      {hasRealAvg ? (
        <span className="font-semibold tabular-nums text-slate-200">
          {parsedAvg.toFixed(1)}
        </span>
      ) : stars > 0 ? (
        <span className="font-semibold tabular-nums text-slate-200">
          {stars}.0
        </span>
      ) : null}

      <span className="tabular-nums text-slate-400">
        {hasRealAvg || stars > 0
          ? compact
            ? `(${reviewCount})`
            : `(${reviewCount} seller ${reviewCount === 1 ? "review" : "reviews"})`
          : `${reviewCount} seller ${reviewCount === 1 ? "review" : "reviews"}`}
      </span>
    </div>
  );
}
