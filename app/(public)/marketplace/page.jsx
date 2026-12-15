import { MarketplaceBrowser } from "@/components/marketplace/MarketplaceBrowser";
import { SponsoredAdSection } from "@/components/ads/SponsoredAdSection";
import { MARKETPLACE_BROWSE_CATEGORIES } from "@/lib/constants/marketplace";
import { getMarketplaceListingsSafe } from "@/lib/data/publicQueries";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Marketplace",
  description:
    "Browse automobiles, gadgets, electronics, home furnitures, home appliances, books, fashion, and more around MOUAU, Umudike, and Umuahia.",
};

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
  const verifiedOnly = sp.verified === "1" || sp.verified === "true";
  const sort = typeof sp.sort === "string" ? sp.sort : "newest";

  const { products, error } = await getMarketplaceListingsSafe({
    q,
    category,
    location,
    condition,
    minPrice,
    maxPrice,
    minStars,
    verifiedOnly,
    sort,
  });

  return (
    <div className="space-y-6">
      <MarketplaceBrowser
        products={products}
        loadError={error}
        referenceNowMs={Date.now()}
        categories={MARKETPLACE_BROWSE_CATEGORIES}
        conditions={MARKETPLACE_CONDITIONS}
        sortOptions={MARKETPLACE_SORT_OPTIONS}
        initialQ={q}
        initialLocation={location}
        initialCategory={category}
        initialCondition={condition}
        initialMinPrice={minPrice}
        initialMaxPrice={maxPrice}
        initialMinStars={minStars}
        initialVerifiedOnly={verifiedOnly}
        initialSort={sort}
      />
      <SponsoredAdSection placement="marketplace" compact />
    </div>
  );
}
