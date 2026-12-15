import { PageHeader } from "@/components/layout/PageHeader";
import { UrlFilterBar } from "@/components/filters/UrlFilterBar";
import { ServiceCard } from "@/components/cards/PublicCards";
import { EmptyState } from "@/components/ui/EmptyState";
import { AuthLinkActionButton } from "@/components/ui/AuthLinkActionButton";
import { SponsoredAdSection } from "@/components/ads/SponsoredAdSection";
import { getServices } from "@/lib/data/publicQueries";

export const metadata = {
  title: "Services",
  description:
    "Discover student and local services including web design, laundry, hairdressing, tutoring, and tech repairs around MOUAU and Umudike.",
};

const SERVICE_CATEGORIES = [
  "All",
  "Website Development",
  "Graphic Design",
  "Laundry",
  "Hairdressing & Makeup",
  "Private Tutoring",
  "Phone & Laptop Repairs",
  "Photography",
  "Catering",
  "Cleaning",
  "Other",
];

export default async function ServicesPage({ searchParams }) {
  const sp = (await searchParams) || {};
  const q = typeof sp.q === "string" ? sp.q : "";
  const category = typeof sp.category === "string" ? sp.category : "All";
  const location = typeof sp.location === "string" ? sp.location : "All Locations";

  const services = await getServices({ q, category, location });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Skills & Local Services"
        title="Services Directory"
        description="Browse trusted student and local service providers around MOUAU, Umudike, and Umuahia."
        action={
          <AuthLinkActionButton
            href="/dashboard/publish?type=service"
            label="Advertise a Service"
            promptTitle="Advertise a Service"
            promptMessage="Create a free MOUAU Connect account to list your skills and advertise your services."
          />
        }
      />

      <UrlFilterBar
        initialQ={q}
        initialLocation={location}
        initialCategory={category}
        categories={SERVICE_CATEGORIES}
        searchPlaceholder="Search web design, laundry, tutoring, repairs, hair…"
      />

      {services.length === 0 ? (
        <EmptyState
          icon="🛠️"
          title="No services match your filters"
          description="Try clearing your category or location filter to browse all available services."
          resetHref="/services"
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((service) => (
            <ServiceCard key={service.id} service={service} />
          ))}
        </div>
      )}

      <SponsoredAdSection placement="services" compact />
    </div>
  );
}
