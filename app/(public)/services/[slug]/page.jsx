import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { ExploreBackButton } from "@/components/explore/ExploreBackButton";
import { Badge } from "@/components/ui/Badge";
import { ListingDetailActions } from "@/components/listings/ListingDetailActions";
import { getServiceBySlug } from "@/lib/data/publicQueries";
import { formatNairaText, initials } from "@/lib/utils/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const service = await getServiceBySlug(slug);
  if (!service) return { title: "Service Not Found" };
  return {
    title: service.title,
    description: service.description,
  };
}

export default async function ServiceDetailPage({ params }) {
  const { slug } = await params;
  const service = await getServiceBySlug(slug);
  if (!service) notFound();

  return (
    <div className="space-y-6">
      <ExploreBackButton fallbackHref="/services" label="Back to Services" />
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Services", href: "/services" },
          { label: service.title },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <article className="space-y-5 surface-panel p-6 sm:p-8 lg:col-span-8">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="brand">{service.category}</Badge>
            <Badge variant="goldSubtle">
              {Number(service.review_count) > 0 && Number.isFinite(Number(service.rating_avg))
                ? `${service.rating_avg} ★ (${service.review_count} reviews)`
                : "No reviews yet"}
            </Badge>
            <Badge variant="subtle">{service.campus_location}</Badge>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {service.title}
          </h1>

          <p className="text-2xl font-black text-emerald-400">
            {formatNairaText(service.price_text, "Contact for quote")}
          </p>

          <div className="border-t border-white/[0.08] pt-5">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              Service Overview
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              {service.description}
            </p>
          </div>
        </article>

        <aside className="lg:col-span-4">
          <div className="surface-panel p-6">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              Service Provider
            </h2>
            <div className="mt-4 flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600 font-black text-white">
                {initials(service.provider_name)}
              </div>
              <div>
                <p className="font-semibold text-white">
                  {service.provider_name}{" "}
                  {service.provider_verified && !service.is_sample && (
                    <span className="text-emerald-400">✔</span>
                  )}
                </p>
                <p className="text-xs text-slate-400">
                  {service.campus_location}
                </p>
              </div>
            </div>

            {service.provider_username && (
              <Link
                href={`/people/${service.provider_username}`}
                className="mt-3 inline-block text-xs font-bold text-brand-400 hover:text-brand-300 hover:underline"
              >
                View provider public profile →
              </Link>
            )}

            <ListingDetailActions
              itemType="service"
              itemSlug={service.slug}
              itemTitle={service.title}
              itemPriceText={formatNairaText(service.price_text, "")}
              itemHref={`/services/${service.slug}`}
              contactLabel="Contact Provider"
              contactPromptTitle="Contact Service Provider"
              contactPromptMessage="Join MOUAU Connect to message service providers, discuss requirements, and book services."
              recipientId={service.provider_id || ""}
              recipientUsername={service.provider_username || ""}
              recipientName={service.provider_name || ""}
              saveLabel="Save Service"
              savedLabel="Saved Service"
              savePromptTitle="Save Service"
              savePromptMessage="Join MOUAU Connect to bookmark trusted campus service providers in your Saved Items."
              reportTargetType="service"
              reportTargetId={service.slug}
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
