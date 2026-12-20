import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { ExploreBackButton } from "@/components/explore/ExploreBackButton";
import { Badge } from "@/components/ui/Badge";
import { ListingDetailActions } from "@/components/listings/ListingDetailActions";
import { getOpportunityBySlug } from "@/lib/data/publicQueries";
import { safeExternalUrl } from "@/lib/utils/events";
import { extractOpportunityMedia } from "@/lib/utils/format";
import { OpportunityImageGallery } from "@/components/opportunities/OpportunityImageGallery";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const item = await getOpportunityBySlug(slug);
  if (!item) return { title: "Opportunity Not Found" };
  const { cleanDescription } = extractOpportunityMedia(item);
  return {
    title: item.title,
    description: cleanDescription,
  };
}

export default async function OpportunityDetailPage({ params }) {
  const { slug } = await params;
  const item = await getOpportunityBySlug(slug);
  if (!item) notFound();
  const { images, campusLocation, cleanDescription } = extractOpportunityMedia(item);

  return (
    <div className="space-y-6">
      <ExploreBackButton fallbackHref="/opportunities" label="Back to Opportunities" />
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Opportunities", href: "/opportunities" },
          { label: item.title },
        ]}
      />

      <article className="mx-auto max-w-4xl space-y-6 surface-panel p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="brand">{item.opportunity_type}</Badge>
          <Badge variant="subtle">{item.is_closed ? "Closed" : item.is_expired ? "Expired" : item.is_closing_soon ? "Closing soon" : "Open"}</Badge>
          <Badge variant={item.is_expired ? "danger" : item.is_closing_soon ? "goldSubtle" : "subtle"}>
            Deadline · {item.deadline}
          </Badge>
          <Badge variant="subtle">Source: {item.source_name}</Badge>
          {campusLocation && <Badge variant="subtle">{campusLocation}</Badge>}
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
          {item.title}
        </h1>

        <OpportunityImageGallery images={images} title={item.title} />

        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gold-400/90">
            Award / Benefit
          </p>
          <p className="whitespace-pre-line text-base font-bold leading-relaxed text-gold-400 sm:text-lg">
            {item.benefit_text}
          </p>
        </div>

        <div className="space-y-4 border-t border-white/[0.08] pt-5">
          <div>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              Overview
            </h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-300">
              {cleanDescription}
            </p>
          </div>

          <div className="rounded-2xl border border-brand-700/60 bg-forest-950/80 p-4">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              Eligibility Requirements
            </h2>
            <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-300">
              {item.eligibility}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          {safeExternalUrl(item.official_url) && (
            <a
              href={safeExternalUrl(item.official_url)}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl bg-brand-600 px-6 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-brand-700"
            >
              Visit Official Application Portal ↗
            </a>
          )}
          <ListingDetailActions
            itemType="opportunity"
            itemSlug={item.slug}
            itemTitle={item.title}
            itemPriceText={item.benefit_text || item.deadline || ""}
            itemHref={`/opportunities/${item.slug}`}
            showContact={false}
            saveLabel="Save Opportunity"
            savedLabel="Saved Opportunity"
            savePromptTitle="Save Opportunity"
            savePromptMessage="Join MOUAU Connect to bookmark scholarships, SIWES, and grants in your Saved Items."
            layout="inline"
          />
        </div>
      </article>
    </div>
  );
}
