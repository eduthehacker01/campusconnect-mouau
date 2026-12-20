import { PageHeader } from "@/components/layout/PageHeader";
import { UrlFilterBar } from "@/components/filters/UrlFilterBar";
import { OpportunityCard } from "@/components/cards/PublicCards";
import { EmptyState } from "@/components/ui/EmptyState";
import { AuthLinkActionButton } from "@/components/ui/AuthLinkActionButton";
import { getOpportunities } from "@/lib/data/publicQueries";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Opportunities",
  description:
    "Discover scholarships, internships, SIWES placements, grants, fellowships, competitions, bootcamps, and training programmes.",
};

const OPPORTUNITY_TYPES = [
  "All",
  "Scholarship",
  "Internship",
  "SIWES",
  "Grant",
  "Fellowship",
  "Competition",
  "Tech Bootcamp",
  "Training Programme",
];

export default async function OpportunitiesPage({ searchParams }) {
  const sp = (await searchParams) || {};
  const q = typeof sp.q === "string" ? sp.q : "";
  const type = typeof sp.type === "string" ? sp.type : "All";
  const location =
    typeof sp.location === "string" ? sp.location : "All Locations";

  const opportunities = await getOpportunities({ q, type, location });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Academic & Career Growth"
        title="Opportunities"
        description="Browse scholarships, internships, SIWES placements, grants, fellowships, competitions, bootcamps, and training programmes with clear eligibility and source links."
        action={
          <AuthLinkActionButton
            href="/dashboard/publish?type=opportunity"
            label="Post Opportunity"
            promptTitle="Post an Opportunity"
            promptMessage="Create a free MOUAU Connect account to share scholarships, SIWES placements, internships, grants, or bootcamps with students."
          />
        }
      />

      <UrlFilterBar
        initialQ={q}
        initialCategory={type}
        initialLocation={location}
        categoryParamName="type"
        categories={OPPORTUNITY_TYPES}
        showLocation={true}
        searchPlaceholder="Search scholarships, SIWES, grants, bootcamps…"
      />

      {opportunities.length === 0 ? (
        <EmptyState
          icon="🎓"
          title="No opportunities match your filters"
          description="Try selecting a different opportunity type or clearing your search query."
          resetHref="/opportunities"
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {opportunities.map((item) => (
            <OpportunityCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
