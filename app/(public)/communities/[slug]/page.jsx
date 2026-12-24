import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { ExploreBackButton } from "@/components/explore/ExploreBackButton";
import { CommunityInteractiveHub } from "@/components/communities/CommunityInteractiveHub";
import { getCommunityBySlug } from "@/lib/data/publicQueries";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const community = await getCommunityBySlug(slug);
  if (!community) return { title: "Community Not Found" };
  return {
    title: community.name,
    description: community.description,
  };
}

export default async function CommunityDetailPage({ params, searchParams }) {
  const { slug } = await params;
  const sp = (await searchParams) || {};
  const fromMyCommunities = sp?.from === "my-communities";
  const community = await getCommunityBySlug(slug);
  if (!community) notFound();

  return (
    <div className="space-y-6">
      <ExploreBackButton
        forceHref={fromMyCommunities ? "/dashboard/communities" : ""}
        fallbackHref="/communities"
        label="Back to Communities"
      />
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Communities", href: "/communities" },
          { label: community.name },
        ]}
      />

      <CommunityInteractiveHub community={community} />
    </div>
  );
}
