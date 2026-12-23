import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { ExploreBackButton } from "@/components/explore/ExploreBackButton";
import { Badge } from "@/components/ui/Badge";
import { ListingDetailActions } from "@/components/listings/ListingDetailActions";
import { getBusinessBySlug } from "@/lib/data/publicQueries";
import { MediaSlideshow } from "@/components/media/MediaSlideshow";
import { extractBusinessMedia, formatNaira } from "@/lib/utils/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const business = await getBusinessBySlug(slug);
  if (!business) return { title: "Business Not Found" };
  const { cleanText } = extractBusinessMedia(business);
  return {
    title: business.name,
    description: cleanText,
  };
}

export default async function BusinessDetailPage({ params }) {
  const { slug } = await params;
  const business = await getBusinessBySlug(slug);
  if (!business) notFound();
  const { mediaItems, cleanText, contactPhone, contactEmail } = extractBusinessMedia(business);

  return (
    <div className="space-y-8">
      <ExploreBackButton fallbackHref="/food-and-businesses" label="Back to Food & Businesses" />
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Food & Businesses", href: "/food-and-businesses" },
          { label: business.name },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <article className="space-y-6 surface-panel p-6 sm:p-8 lg:col-span-8">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="gold">{business.business_type}</Badge>
            {business.verified && !business.is_sample && <Badge variant="verified">✔ Verified</Badge>}
          </div>

          <MediaSlideshow
            mediaItems={mediaItems}
            alt={business.name}
            containerClassName="rounded-2xl border border-white/10 bg-forest-950/70"
            mediaHeightClass="h-[260px] w-full sm:h-[400px]"
            imageFitClass="object-contain"
          />

          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {business.name}
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              {business.address} • {business.campus_location}
            </p>
            <p className="mt-1 text-xs font-semibold text-emerald-400">
              {business.opening_hours} • Typical range: {business.price_range}
            </p>
          </div>

          <p className="text-sm leading-relaxed text-slate-300">
            {cleanText}
          </p>

          {/* Menu / Available Services */}
          {Array.isArray(business.menu_items) && business.menu_items.length > 0 && (
            <div className="border-t border-white/[0.08] pt-5">
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-400">
                Menu & Available Services
              </h2>
              <div className="mt-3 divide-y divide-brand-800/60 rounded-2xl border border-white/[0.08] bg-forest-950/75">
                {business.menu_items.map((item) => (
                  <div
                    key={item.name}
                    className="flex items-start justify-between gap-4 p-4"
                  >
                    <div>
                      <p className="text-sm font-semibold text-white">
                        {item.name}
                      </p>
                      {item.description && (
                        <p className="mt-0.5 text-xs text-slate-400">
                          {item.description}
                        </p>
                      )}
                      <span className="mt-1 inline-block text-[10px] font-bold uppercase tracking-wider text-brand-400">
                        {item.category}
                      </span>
                    </div>
                    <p className="shrink-0 text-sm font-black text-gold-400">
                      {formatNaira(item.price_ngn)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </article>

        <aside className="lg:col-span-4">
          <div className="surface-panel p-6">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              Connect With Business
            </h2>
            {(() => {
              const specialtyItems = String(business.specialty || "")
                .split(/\r?\n/)
                .map((line) => line.replace(/^\s*[•*-]\s*/, "").trim())
                .filter(
                  (line) =>
                    Boolean(line) &&
                    !/^business\s+(highlights|specialties):?$/i.test(line) &&
                    !/^[.\-•*\s]+$/.test(line)
                );
              if (specialtyItems.length === 0) return null;
              if (specialtyItems.length === 1) {
                return (
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">
                    Specialties: {specialtyItems[0]}
                  </p>
                );
              }
              return (
                <div className="mt-3">
                  <p className="text-xs font-semibold text-slate-300">
                    Highlights &amp; Specialties
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-400">
                    {specialtyItems.map((itemText, idx) => (
                      <li key={`${idx}-${itemText}`}>{itemText}</li>
                    ))}
                  </ul>
                </div>
              );
            })()}
            {(contactPhone || contactEmail) && (
              <div className="mt-3 space-y-1.5 rounded-xl border border-white/[0.08] bg-forest-950/60 p-3 text-xs">
                {contactPhone && (
                  <p className="truncate text-slate-300">
                    Phone:{" "}
                    <a
                      href={`tel:${contactPhone.replace(/\s+/g, "")}`}
                      className="font-semibold text-brand-400 hover:underline"
                    >
                      {contactPhone}
                    </a>
                  </p>
                )}
                {contactEmail && (
                  <p className="truncate text-slate-300">
                    Email:{" "}
                    <a
                      href={`mailto:${contactEmail}`}
                      className="font-semibold text-brand-400 hover:underline"
                    >
                      {contactEmail}
                    </a>
                  </p>
                )}
              </div>
            )}
            <ListingDetailActions
              itemType="business"
              itemSlug={business.slug}
              itemTitle={business.name}
              itemPriceText={business.price_range || business.business_type || ""}
              itemHref={`/food-and-businesses/${business.slug}`}
              contactLabel="Contact Business"
              contactPromptTitle={`Message ${business.name}`}
              contactPromptMessage="Join MOUAU Connect to message local businesses, place inquiries, and save your favourite spots."
              recipientId={business.owner_id || ""}
              recipientUsername={business.owner_username || ""}
              recipientName={business.name || ""}
              saveLabel="Save Business"
              savedLabel="Saved Business"
              savePromptTitle={`Save ${business.name}`}
              savePromptMessage="Join MOUAU Connect to bookmark your favourite MOUAU & Umudike food spots and businesses."
              reportTargetType="business"
              reportTargetId={business.slug}
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
