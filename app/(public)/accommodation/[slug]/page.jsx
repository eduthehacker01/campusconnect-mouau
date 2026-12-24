import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { ExploreBackButton } from "@/components/explore/ExploreBackButton";
import { Badge } from "@/components/ui/Badge";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { SafetyBanner } from "@/components/ui/SafetyBanner";
import { ListingDetailActions } from "@/components/listings/ListingDetailActions";
import { MediaSlideshow } from "@/components/media/MediaSlideshow";
import { getAccommodationBySlug } from "@/lib/data/publicQueries";
import { extractAccommodationMedia, formatNaira } from "@/lib/utils/format";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const item = await getAccommodationBySlug(slug);
  if (!item) return { title: "Accommodation Not Found" };
  return {
    title: item.title,
    description: item.description,
  };
}

export default async function AccommodationDetailPage({ params }) {
  const { slug } = await params;
  const item = await getAccommodationBySlug(slug);
  if (!item) notFound();

  const { mediaItems, cleanText } = extractAccommodationMedia(item);

  return (
    <div className="space-y-6">
      <ExploreBackButton fallbackHref="/accommodation" label="Back to Accommodation" />
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Accommodation", href: "/accommodation" },
          { label: item.title },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <article className="space-y-6 surface-panel p-6 sm:p-8 lg:col-span-8">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={
                item.listing_type.includes("Roommate") ? "gold" : "brand"
              }
            >
              {item.listing_type}
            </Badge>
            <Badge variant="subtle">{item.area}</Badge>
            <Badge variant="subtle">{item.campus_location}</Badge>
          </div>

          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {item.title}
            </h1>
            <p className="mt-3 text-2xl font-black text-gold-400">
              {formatNaira(item.price_ngn)}{" "}
              <span className="text-sm font-semibold text-slate-300">
                / {item.price_period}
              </span>
            </p>
          </div>

          {mediaItems.length > 0 && (
            <MediaSlideshow
              mediaItems={mediaItems}
              alt={item.title}
              containerClassName="overflow-hidden rounded-xl border border-white/[0.08] bg-forest-950/75"
              mediaHeightClass="h-64 sm:h-80 w-full"
              imageFitClass="object-contain"
              enableLightbox
            />
          )}

          <div>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              Description
            </h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-300">
              {cleanText}
            </p>
          </div>

          {Array.isArray(item.amenities) && item.amenities.length > 0 && (
            <div>
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
                Amenities & Features
              </h2>
              <div className="mt-2 flex flex-wrap gap-2">
                {item.amenities.map((am) => (
                  <Badge key={am} variant="verified">
                    ✔ {am}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          <SafetyBanner
            icon="🏘️"
            title="Inspect Before Paying"
            message="Visit the property in person during daytime, confirm water/electricity arrangements, and verify ownership before making any payment."
          />
        </article>

        <aside className="lg:col-span-4">
          <div className="surface-panel p-6">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              Listed By
            </h2>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <p className="text-base font-semibold text-white">
                {item.lister_name}
              </p>
              {item.lister_verified && (
                <VerifiedBadge label="Verified" size="xs" />
              )}
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {item.area} • {item.campus_location}
            </p>

            <ListingDetailActions
              itemType="accommodation"
              itemSlug={item.slug}
              itemTitle={item.title}
              itemPriceText={`${formatNaira(item.price_ngn)} / ${item.price_period}`}
              itemHref={`/accommodation/${item.slug}`}
              contactLabel="Contact Lister"
              contactPromptTitle="Contact Caretaker / Roommate"
              contactPromptMessage="Join MOUAU Connect to message the caretaker or prospective roommate and arrange an inspection."
              recipientUsername={item.lister_username || ""}
              recipientName={item.lister_name || ""}
              saveLabel="Save Accommodation"
              savedLabel="Saved Accommodation"
              savePromptTitle="Save Accommodation"
              savePromptMessage="Join MOUAU Connect to bookmark hostels, rooms, and roommate listings in your Saved Items."
              reportTargetType="accommodation"
              reportTargetId={item.slug}
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
