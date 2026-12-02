import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { Badge } from "@/components/ui/Badge";
import { SafetyBanner } from "@/components/ui/SafetyBanner";
import { ProtectedActionButton } from "@/components/auth/ProtectedActionButton";
import { getAccommodationBySlug } from "@/lib/data/publicQueries";
import { formatNaira } from "@/lib/utils/format";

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

  return (
    <div className="space-y-6">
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

          <div>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              Description
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              {item.description}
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
            <p className="mt-3 text-base font-semibold text-white">
              {item.lister_name}{" "}
              {item.lister_verified && (
                <span className="text-emerald-400">✔</span>
              )}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {item.area} • {item.campus_location}
            </p>

            <div className="mt-5 space-y-2.5">
              <ProtectedActionButton
                promptTitle="Contact Caretaker / Roommate"
                promptMessage="Join MOUAU Connect to message the caretaker or prospective roommate and arrange an inspection."
                className="btn-primary w-full py-2.5 text-sm"
              >
                Contact Lister
              </ProtectedActionButton>
              <ProtectedActionButton
                promptTitle="Report Listing"
                promptMessage="Log in or create a free account to report suspicious accommodation listings."
                className="btn-danger w-full"
              >
                Report Listing
              </ProtectedActionButton>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
