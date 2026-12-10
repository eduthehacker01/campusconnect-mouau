import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { Badge } from "@/components/ui/Badge";
import { SafetyBanner } from "@/components/ui/SafetyBanner";
import { ProductCard } from "@/components/cards/PublicCards";
import { ProductDetailActions } from "@/components/marketplace/ProductDetailActions";
import { SellerStarRating } from "@/components/marketplace/SellerStarRating";
import { SellerReviewsSection } from "@/components/marketplace/SellerReviewsSection";
import {
  getMarketplaceBySlug,
  getSellerReviewsForItem,
} from "@/lib/data/publicQueries";
import { formatNaira, initials } from "@/lib/utils/format";
import {
  CheckCircleIcon,
  MapPinIcon,
  ShoppingBagIcon,
} from "@/components/ui/Icons";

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
  const { item, related } = await getMarketplaceBySlug(slug);

  if (!item) notFound();

  const sellerReviews = await getSellerReviewsForItem(item);

  const mainImage =
    Array.isArray(item.image_urls) && item.image_urls.length > 0
      ? item.image_urls[0]
      : null;

  return (
    <div className="space-y-8">
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Marketplace", href: "/marketplace" },
          { label: item.title },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Main Product Information */}
        <article className="surface-panel space-y-6 overflow-hidden p-6 sm:p-8 lg:col-span-8">
          <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-gradient-to-br from-forest-950 via-[#0d1f0f] to-brand-950/70">
            {mainImage ? (
              <img
                src={mainImage}
                alt={item.title}
                fetchPriority="high"
                decoding="async"
                className="max-h-[380px] w-full object-cover"
              />
            ) : (
              <div className="flex h-48 flex-col items-center justify-center gap-2.5 px-4 text-center sm:h-56">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-brand-500/30 bg-brand-600/15 text-brand-300">
                  <ShoppingBagIcon className="h-6 w-6" />
                </span>
                <p className="text-xs font-medium text-slate-300">
                  {item.category} · {item.condition}
                </p>
                <p className="text-[11px] text-slate-500">
                  Product photos appear here when uploaded by the seller
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="brand">{item.category}</Badge>
            <Badge variant="subtle">Condition: {item.condition}</Badge>
            <Badge variant="subtle">
              <MapPinIcon className="h-3 w-3" />
              {item.campus_location}
            </Badge>
          </div>

          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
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
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-300">
              {item.description}
            </p>
          </div>

          <SafetyBanner
            title="Buy Safely"
            message="Meet the seller in a well-lit public location, test electronics before paying, and never transfer money before verifying the item."
          />
        </article>

        {/* Sticky Seller & Action Sidebar */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="surface-panel p-6">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              Seller Information
            </h2>

            <div className="mt-4 flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-brand-500/30 bg-brand-600/20 text-sm font-bold text-brand-300">
                {initials(item.seller_name)}
              </div>
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 font-semibold text-white">
                  <span className="truncate">{item.seller_name}</span>
                  {item.seller_verified && (
                    <CheckCircleIcon
                      className="h-4 w-4 shrink-0 text-brand-400"
                      title="Verified Seller"
                    />
                  )}
                </p>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-400">
                  <MapPinIcon className="h-3 w-3 text-slate-500" />
                  <span>{item.campus_location}</span>
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <SellerStarRating count={sellerReviews.length} />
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
                Give / read seller reviews →
              </a>
            </div>

            <ProductDetailActions item={item} />
          </div>
        </aside>
      </div>

      <SellerReviewsSection item={item} initialReviews={sellerReviews} />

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
