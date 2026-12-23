import { PageHeader } from "@/components/layout/PageHeader";
import { UrlFilterBar } from "@/components/filters/UrlFilterBar";
import { AccommodationCard } from "@/components/cards/PublicCards";
import { EmptyState } from "@/components/ui/EmptyState";
import { SafetyBanner } from "@/components/ui/SafetyBanner";
import { AuthLinkActionButton } from "@/components/ui/AuthLinkActionButton";
import { SponsoredAdSection } from "@/components/ads/SponsoredAdSection";
import { getAccommodations } from "@/lib/data/publicQueries";

export const metadata = {
  title: "Accommodation",
  description:
    "Browse available rooms, hostels, self-contained apartments, shared apartments, and roommate opportunities around MOUAU and Umudike.",
};

const ACCOMMODATION_TYPES = [
  "All",
  "Room",
  "Hostel",
  "Self-Contained",
  "Shared Apartment",
  "Roommate Needed",
];

const ACCOMMODATION_SORT_OPTIONS = [
  { value: "newest", label: "Recommended" },
  { value: "price_asc", label: "Rent: Low to High" },
  { value: "price_desc", label: "Rent: High to Low" },
];

export default async function AccommodationPage({ searchParams }) {
  const sp = (await searchParams) || {};
  const q = typeof sp.q === "string" ? sp.q : "";
  const type = typeof sp.type === "string" ? sp.type : "All";
  const location = typeof sp.location === "string" ? sp.location : "All Locations";
  const minPrice = typeof sp.minPrice === "string" ? sp.minPrice : "";
  const maxPrice = typeof sp.maxPrice === "string" ? sp.maxPrice : "";
  const sort = typeof sp.sort === "string" ? sp.sort : "newest";

  const listings = await getAccommodations({
    q,
    type,
    location,
    minPrice,
    maxPrice,
    sort,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Lodges, Hostels & Roommates"
        title="Accommodation"
        description="Find available rooms, hostels, self-contained apartments, shared apartments, and roommate opportunities around MOUAU, Umudike, Ndoro, and Ahiaeke."
        action={
          <AuthLinkActionButton
            href="/dashboard/publish?type=accommodation"
            label="Post Listing"
            promptTitle="Post an Accommodation Listing"
            promptMessage="Join MOUAU Connect to list available rooms, lodges, or find a compatible roommate."
          />
        }
      />

      <SafetyBanner
        icon="🏘️"
        title="Accommodation Anti-Scam Notice"
        message="Always physically inspect any room or lodge and verify the caretaker or landlord before paying rent."
      />

      <UrlFilterBar
        initialQ={q}
        initialLocation={location}
        initialCategory={type}
        initialMinPrice={minPrice}
        initialMaxPrice={maxPrice}
        initialSort={sort}
        categoryParamName="type"
        categories={ACCOMMODATION_TYPES}
        sortOptions={ACCOMMODATION_SORT_OPTIONS}
        showPriceRange
        searchPlaceholder="Search by area (Ndoro, Ahiaeke, Umudike)…"
      />

      {listings.length === 0 ? (
        q.trim() ||
        minPrice ||
        maxPrice ||
        (type && type !== "All") ||
        (location && location !== "All Locations") ? (
          <EmptyState
            icon="🏘️"
            title="No accommodation listings match your filters"
            description="Try adjusting your budget range, listing type, or campus location."
            resetHref="/accommodation"
          />
        ) : (
          <EmptyState
            icon="🏘️"
            title="No accommodation listings posted yet"
            description="Be the first to list an available room, lodge, or roommate spot around Umudike."
            resetHref="/dashboard/publish?type=accommodation"
            resetLabel="Post a Listing"
          />
        )
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {listings.map((item) => (
            <AccommodationCard key={item.id} item={item} />
          ))}
        </div>
      )}

      <SponsoredAdSection placement="explore" compact />
    </div>
  );
}
