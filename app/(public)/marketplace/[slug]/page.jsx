import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { Badge } from "@/components/ui/Badge";
import { MarketplaceSafetyNotice } from "@/components/marketplace/MarketplaceSafetyNotice";
import { ProductCard } from "@/components/cards/PublicCards";
import { ProductMediaGallery } from "@/components/marketplace/ProductMediaGallery";
import { ProductDetailActions } from "@/components/marketplace/ProductDetailActions";
import { MarketplaceBackButton } from "@/components/marketplace/MarketplaceBackButton";
import { SellerStarRating } from "@/components/marketplace/SellerStarRating";
import { SellerReviewsSection } from "@/components/marketplace/SellerReviewsSection";
import {
  extractProductMedia,
  getMarketplaceSafetyGuidance,
} from "@/lib/constants/marketplace";
import { computeSellerReviewSummary } from "@/lib/utils/sellerRating";
import {
  getMarketplaceBySlug,
  getSellerReviewsForItem,
} from "@/lib/data/publicQueries";
import { formatNaira, initials } from "@/lib/utils/format";
import {
  MapPinIcon,
  VerifiedBadgeIcon,
} from "@/components/ui/Icons";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const { item } = await getMarketplaceBySlug(slug);
  if (!item) return { title: "Product Not Found" };
  return {
    title: item.title,
    description: item.description,
  };
}

export default async function ProductDetailPage({ params }) {
  const { slug } = await params;
  const { item, related, sellerListings = [] } = await getMarketplaceBySlug(slug);

  if (!item) notFound();

  const sellerReviews = await getSellerReviewsForItem(item);
  const { count: sellerReviewCount, averageRating: sellerAvgRating } =
    computeSellerReviewSummary(sellerReviews);
  const safety = getMarketplaceSafetyGuidance(item.category);
  const { images, videoUrl } = extractProductMedia(item);

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MarketplaceBackButton
          mode="to-marketplace"
          fallbackHref="/marketplace"
          ariaLabel="Back to Marketplace"
          label="Back to Marketplace"
        />
        <div className="hidden min-w-0 sm:block">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Marketplace", href: "/marketplace" },
              { label: item.title },
            ]}
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Main Product Information */}
        <article className="surface-panel space-y-6 overflow-hidden p-4 sm:p-6 lg:col-span-8 lg:p-8">
          <ProductMediaGallery
            title={item.title}
            category={item.category}
            condition={item.condition}
            images={images}
            videoUrl={videoUrl}
          />

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="brand">{item.category}</Badge>
            <Badge variant="subtle">Condition: {item.condition}</Badge>
            {item.is_negotiable && <Badge variant="verified">Negotiable</Badge>}
            {item.status === "sold" && <Badge variant="gold">Sold</Badge>}
            <Badge variant="subtle">
              <MapPinIcon className="h-3 w-3" />
              {item.campus_location}
            </Badge>
          </div>

          <div>
            <h1 className="break-words text-xl font-bold tracking-tight text-white sm:text-3xl">
              {item.title}
            </h1>
            <p className="mt-3 text-2xl font-bold tabular-nums text-white sm:text-3xl">
              {formatNaira(item.price_ngn)}
            </p>
          </div>

          <div className="border-t border-white/[0.08] pt-5">
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-400">
              Product Description
            </h2>
            <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-slate-300">
              {item.description}
            </p>
          </div>

          <MarketplaceSafetyNotice
            variant="detail"
            categoryTitle={safety.title}
            categoryMessage={safety.message}
          />
        </article>

        {/* Sticky Seller & Action Sidebar */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="surface-panel p-5 sm:p-6">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              Seller Information
            </h2>

            <div className="mt-4 flex items-center gap-3">
              {item.seller_avatar_url ? (
                <img
                  src={item.seller_avatar_url}
                  alt={item.seller_name}
                  className="h-12 w-12 shrink-0 rounded-xl border border-white/15 object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-brand-500/30 bg-brand-600/20 text-sm font-bold text-brand-300">
                  {initials(item.seller_name)}
                </div>
              )}
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 font-semibold text-white">
                  <span className="truncate">{item.seller_name}</span>
                  {item.has_verification_badge && (
                    <VerifiedBadgeIcon
                      className="h-4 w-4 shrink-0"
                      title="Verified Member"
                    />
                  )}
                </p>
                {item.seller_verified && (
                  <p className="mt-0.5 text-[11px] font-medium text-brand-400">
                    Verified Marketplace Seller
                  </p>
                )}
                <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-400">
                  <MapPinIcon className="h-3 w-3 shrink-0 text-slate-500" />
                  <span className="truncate">{item.campus_location}</span>
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <SellerStarRating
                count={sellerReviewCount}
                averageRating={sellerAvgRating}
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3">
              {item.seller_username && (
                <Link
                  href={`/people/${item.seller_username}`}
                  className="inline-block text-xs font-medium text-brand-400 transition hover:text-brand-300 hover:underline"
                >
                  View seller public profile →
                </Link>
              )}
              <a
                href="#seller-reviews"
                className="inline-block text-xs font-medium text-amber-300 transition hover:text-amber-200 hover:underline"
              >
                {sellerReviews.length > 0
                  ? "Give / read seller reviews →"
                  : "Leave first review →"}
              </a>
            </div>

            <ProductDetailActions item={item} />
          </div>
        </aside>
      </div>

      <SellerReviewsSection item={item} initialReviews={sellerReviews} />

      {/* Other Listings from Seller */}
      {sellerListings.length > 0 && (
        <section>
          <h2 className="mb-4 text-lg font-bold tracking-tight text-white">
            More from {item.seller_name}
          </h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {sellerListings.map((listing) => (
              <ProductCard key={listing.id} item={listing} />
            ))}
          </div>
        </section>
      )}

      {/* Related Products */}
      {related.length > 0 && (
        <section>
          <h2 className="mb-4 text-lg font-bold tracking-tight text-white">
            Related Products
          </h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((rel) => (
              <ProductCard key={rel.id} item={rel} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
