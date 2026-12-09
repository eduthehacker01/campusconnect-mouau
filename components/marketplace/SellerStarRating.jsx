import { StarIcon } from "@/components/ui/Icons";
import { getSellerStarTier } from "@/lib/utils/sellerRating";

export function SellerStarRating({
  count = 0,
  compact = false,
  showMilestone = false,
}) {
  const { stars, nextMilestone, remainingForNext } = getSellerStarTier(count);

  return (
    <div
      className={`inline-flex flex-wrap items-center gap-1.5 ${
        compact ? "text-[11px]" : "text-xs"
      }`}
      title={`${stars}/5 seller stars (${count} reviews · 30 reviews = 1★, 150+ = 5★)`}
    >
      <span className="inline-flex items-center gap-0.5" aria-label={`${stars} out of 5 stars`}>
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

      <span className="font-semibold tabular-nums text-slate-200">
        {stars > 0 ? `${stars}.0` : "0.0"}
      </span>
      <span className="tabular-nums text-slate-400">
        ({count} {count === 1 ? "review" : "reviews"})
      </span>

      {showMilestone && nextMilestone && (
        <span className="text-[11px] text-slate-500">
          · {remainingForNext} more to {stars + 1}★
        </span>
      )}
    </div>
  );
}
