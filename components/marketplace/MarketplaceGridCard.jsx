import Link from "next/link";
import { SaveProductButton } from "@/components/marketplace/SaveProductButton";
import { extractProductMedia } from "@/lib/constants/marketplace";
import { formatNaira } from "@/lib/utils/format";
import {
  CheckCircleIcon,
  ShoppingBagIcon,
  StarIcon,
} from "@/components/ui/Icons";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function MarketplaceGridCard({ item, referenceNowMs = 0 }) {
  const { images, videoUrl, coverImage } = extractProductMedia(item);

  const createdMs = item.created_at ? Date.parse(item.created_at) : NaN;
  const isJustListed =
    Boolean(referenceNowMs) &&
    !Number.isNaN(createdMs) &&
    referenceNowMs - createdMs >= 0 &&
    referenceNowMs - createdMs <= SEVEN_DAYS_MS;

  const sellerStars = Number(item.seller_stars || 0);
  const photoCount = images.length;

  return (
    <article className="group relative flex flex-col">
      {/* Top-right floating Save button kept outside the card Link for clean accessibility */}
      <div className="absolute right-2 top-2 z-10">
        <SaveProductButton item={item} variant="overlay" />
      </div>

      <Link
        href={`/marketplace/${item.slug}`}
        className="flex flex-1 flex-col focus-visible:rounded-xl"
      >
        <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-white/[0.08] bg-gradient-to-br from-forest-950 via-[#0d1f0f] to-brand-950/70 transition duration-200 group-hover:border-brand-500/40">
          {coverImage ? (
            <img
              src={coverImage}
              alt={item.title}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-3 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-brand-500/25 bg-brand-600/15 text-brand-300 transition group-hover:bg-brand-600 group-hover:text-white">
                <ShoppingBagIcon className="h-5 w-5" />
              </span>
              <span className="text-[11px] font-medium text-slate-400">
                {item.category} · {item.condition}
              </span>
            </div>
          )}

          {item.status === "sold" ? (
            <span className="absolute left-2 top-2 rounded-md border border-gold-400/50 bg-black/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-gold-300 backdrop-blur-sm">
              Sold
            </span>
          ) : isJustListed ? (
            <span className="absolute left-2 top-2 rounded-md bg-white/95 px-2 py-0.5 text-[10px] font-bold tracking-tight text-slate-900 shadow-sm">
              Just listed
            </span>
          ) : item.is_featured ? (
            <span className="absolute left-2 top-2 rounded-md border border-amber-400/40 bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-amber-300 backdrop-blur-sm">
              Featured
            </span>
          ) : null}

          <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-1">
            {item.condition ? (
              <span className="truncate rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-slate-200 backdrop-blur-sm">
                {item.condition}
              </span>
            ) : (
              <span />
            )}

            {(photoCount > 1 || videoUrl) && (
              <div className="flex shrink-0 items-center gap-1">
                {photoCount > 1 && (
                  <span className="rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-slate-200 backdrop-blur-sm">
                    {photoCount} photos
                  </span>
                )}
                {videoUrl && (
                  <span className="rounded-md bg-brand-600/85 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                    ▶ Video
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="px-0.5 pt-2">
          <div className="flex items-baseline justify-between gap-1.5">
            <div className="flex min-w-0 items-baseline gap-1.5">
              <p className="text-[15px] font-bold leading-tight tabular-nums text-white sm:text-base">
                {formatNaira(item.price_ngn)}
              </p>
              {item.is_negotiable && (
                <span className="shrink-0 rounded bg-brand-600/20 px-1.5 py-0.5 text-[9px] font-semibold text-brand-300">
                  Negotiable
                </span>
              )}
            </div>
            {item.category && (
              <span className="truncate text-[10px] font-medium text-brand-400/90">
                {item.category}
              </span>
            )}
          </div>

          <h3 className="mt-0.5 line-clamp-1 text-[13px] font-medium leading-snug text-slate-200 transition group-hover:text-brand-300 sm:line-clamp-2 sm:text-sm">
            {item.title}
          </h3>

          <div className="mt-1 flex items-center justify-between gap-1.5 text-[11px] text-slate-400 sm:text-xs">
            <span className="truncate">
              {item.pickup_spot
                ? `Pickup: ${item.pickup_spot}`
                : item.campus_location}
            </span>

            <span className="inline-flex shrink-0 items-center gap-1">
              {sellerStars > 0 && (
                <span
                  className="inline-flex items-center gap-0.5 font-semibold text-amber-300"
                  title={`${sellerStars}/5 seller stars (${item.seller_review_count || 0} reviews)`}
                >
                  <StarIcon className="h-3 w-3 fill-amber-400 text-amber-400" />
                  <span>{sellerStars}</span>
                </span>
              )}
              {item.seller_verified && (
                <CheckCircleIcon
                  className="h-3.5 w-3.5 text-brand-400"
                  title="Verified Seller"
                />
              )}
            </span>
          </div>
        </div>
      </Link>
    </article>
  );
}
