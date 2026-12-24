import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";
import { UrlFilterBar } from "@/components/filters/UrlFilterBar";
import { CommunitiesDiscoverGrid } from "@/components/communities/CommunitiesDiscoverGrid";
import { EmptyState } from "@/components/ui/EmptyState";
import { AuthLinkActionButton } from "@/components/ui/AuthLinkActionButton";
import { SponsoredAdSection } from "@/components/ads/SponsoredAdSection";
import { getCommunities } from "@/lib/data/publicQueries";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Communities",
  description:
    "Discover student and local communities across technology, entrepreneurship, sports, and careers around MOUAU and Umudike.",
};

const COMMUNITY_CATEGORIES = ["All", "Technology", "Business", "Sports", "Career", "Academics"];

export default async function CommunitiesPage({ searchParams }) {
  const sp = (await searchParams) || {};
  const q = typeof sp.q === "string" ? sp.q : "";
  const category = typeof sp.category === "string" ? sp.category : "All";

  const communities = await getCommunities({ q, category });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Interest-Based Hubs"
        title="Campus & Local Communities"
        description="Explore public community groups, see what members are discussing, and join when you create your free account."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/dashboard/communities" className="btn-secondary">
              My Communities
            </Link>
            <AuthLinkActionButton
              href="/dashboard/communities?create=1"
              label="Create Your Own Community"
              promptTitle="Create Your Own Community"
              promptMessage="Join MOUAU Connect to create your own community, invite members, and start discussions."
            />
          </div>
        }
      />

      <UrlFilterBar
        initialQ={q}
        initialCategory={category}
        categories={COMMUNITY_CATEGORIES}
        showLocation={false}
        searchPlaceholder="Search communities by topic, name, or admin…"
      />

      {communities.length === 0 ? (
        <EmptyState
          icon="💬"
          title="No communities match your filters"
          description="Try clearing your category or search query to view all public communities."
          resetHref="/communities"
        />
      ) : (
        <CommunitiesDiscoverGrid communities={communities} />
      )}

      <SponsoredAdSection placement="explore" compact />
    </div>
  );
}
