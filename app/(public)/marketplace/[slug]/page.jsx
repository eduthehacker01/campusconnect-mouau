import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { Badge } from "@/components/ui/Badge";
import { SafetyBanner } from "@/components/ui/SafetyBanner";
import { ProtectedActionButton } from "@/components/auth/ProtectedActionButton";
import { ReportListingButton } from "@/components/ui/ReportListingButton";
import { ShoppingBagIcon } from "@/components/ui/Icons";
import { ProductCard } from "@/components/cards/PublicCards";
import { getMarketplaceBySlug } from "@/lib/data/publicQueries";
import { formatNaira, initials } from "@/lib/utils/format";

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
        <article className="space-y-6 surface-panel overflow-hidden p-6 sm:p-8 lg:col-span-8">
          <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-gradient-to-br from-forest-950 via-[#0d1f0f] to-brand-950/70">
            {Array.isArray(item.image_urls) && item.image_urls.length > 0 ? (
              <img
                src={item.image_urls[0]}
                alt={item.title}
                className="h-60 w-full object-cover sm:h-72"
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
            <Badge variant="gold">{item.category}</Badge>
            <Badge variant="subtle">Condition: {item.condition}</Badge>
            <Badge variant="subtle">{item.campus_location}</Badge>
          </div>

          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {item.title}
            </h1>
            <p className="mt-3 text-2xl sm:text-3xl font-bold tabular-nums text-white">
              {formatNaira(item.price_ngn)}
            </p>
          </div>

          <div className="border-t border-white/[0.08] pt-5">
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-400">
              Product Description
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              {item.description}
            </p>
          </div>

          <SafetyBanner
            title="Buy Safely"
            message="Meet the seller in a public campus area, test electronics before paying, and never transfer money before verifying the item."
          />
        </article>

        {/* Sticky Seller & Action Sidebar */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="surface-panel p-6">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              Seller Information
            </h2>

            <div className="mt-4 flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600 font-black text-white">
                {initials(item.seller_name)}
              </div>
              <div>
                <p className="font-semibold text-white">
                  {item.seller_name}{" "}
                  {item.seller_verified && (
                    <span className="text-emerald-400" title="Verified Seller">
                      ✔
                    </span>
                  )}
                </p>
                <p className="text-xs text-slate-400">
                  {item.campus_location}
                </p>
              </div>
            </div>

            {item.seller_username && (
              <Link
                href={`/people/${item.seller_username}`}
                className="mt-3 inline-block text-xs font-bold text-brand-400 hover:text-brand-300 hover:underline"
              >
                View seller public profile →
              </Link>
            )}

            <div className="mt-5 space-y-2.5">
              <ProtectedActionButton
                promptTitle="Contact Seller"
                promptMessage="Join MOUAU Connect to connect with sellers, ask questions and discover more opportunities."
                className="btn-primary w-full py-2.5 text-sm"
              >
                Contact Seller
              </ProtectedActionButton>

              <ProtectedActionButton
                promptTitle="Save Product"
                promptMessage="Join MOUAU Connect to save products and come back to them anytime."
                className="btn-secondary w-full"
              >
                Save Product
              </ProtectedActionButton>

              <ReportListingButton
                targetType="marketplace"
                targetId={item.slug}
                targetTitle={item.title}
              />
            </div>
          </div>
        </aside>
      </div>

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
