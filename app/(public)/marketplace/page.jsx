import { PageHeader } from "@/components/layout/PageHeader";
import { UrlFilterBar } from "@/components/filters/UrlFilterBar";
import { ProductCard } from "@/components/cards/PublicCards";
import { EmptyState } from "@/components/ui/EmptyState";
import { SafetyBanner } from "@/components/ui/SafetyBanner";
import { PublishProductTrigger } from "@/components/marketplace/PublishProductTrigger";
import { getMarketplaceListings } from "@/lib/data/publicQueries";

export const metadata = {
  title: "Marketplace",
  description:
    "Browse student and community marketplace products around MOUAU, Umudike, and Umuahia.",
};

const MARKETPLACE_CATEGORIES = [
  "All",
  "Electronics",
  "Furniture",
  "Home Appliances",
  "Books",
  "Fashion",
  "Food",
  "Beauty",
];

const MARKETPLACE_CONDITIONS = ["All", "Brand New", "Fairly Used", "Used"];

const MARKETPLACE_SORT_OPTIONS = [
  { value: "newest", label: "Newest First" },
  { value: "featured", label: "Featured First" },
  { value: "rating_desc", label: "Top Rated Sellers" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
];

export default async function MarketplacePage({ searchParams }) {
  const sp = (await searchParams) || {};
  const q = typeof sp.q === "string" ? sp.q : "";
  const category = typeof sp.category === "string" ? sp.category : "All";
  const location = typeof sp.location === "string" ? sp.location : "All Locations";
  const condition = typeof sp.condition === "string" ? sp.condition : "All";
  const minPrice = typeof sp.minPrice === "string" ? sp.minPrice : "";
  const maxPrice = typeof sp.maxPrice === "string" ? sp.maxPrice : "";
  const minStars = typeof sp.minStars === "string" ? sp.minStars : "";
  const sort = typeof sp.sort === "string" ? sp.sort : "newest";

  const products = await getMarketplaceListings({
    q,
    category,
    location,
    condition,
    minPrice,
    maxPrice,
    minStars,
    sort,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Campus & Community Commerce"
        title="Marketplace"
        description="Browse gadgets, furniture, textbooks, appliances, and fashion from students, alumni, and local vendors around MOUAU, Umudike, and Umuahia."
        action={<PublishProductTrigger />}
      />

      <SafetyBanner
        title="Marketplace Safety Tip"
        message="Always inspect items physically in a well-lit public location before paying."
      />

      <UrlFilterBar
        initialQ={q}
        initialLocation={location}
        initialCategory={category}
        initialCondition={condition}
        initialMinPrice={minPrice}
        initialMaxPrice={maxPrice}
        initialMinStars={minStars}
        initialSort={sort}
        categories={MARKETPLACE_CATEGORIES}
        conditionOptions={MARKETPLACE_CONDITIONS}
        sortOptions={MARKETPLACE_SORT_OPTIONS}
        showPriceRange
        showRatingFilter
        collapsibleFilters
        searchPlaceholder="Search laptops, fans, mattresses, books, fashion…"
      />

      <p className="text-xs text-slate-400">
        Showing <strong className="text-slate-200">{products.length}</strong>{" "}
        {products.length === 1 ? "product" : "products"}
      </p>

      {products.length === 0 ? (
        <EmptyState
          icon="🛒"
          title="No marketplace products match your filters"
          description="Try widening your price range, changing the category, or searching with different keywords."
          resetHref="/marketplace"
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((item) => (
            <ProductCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
