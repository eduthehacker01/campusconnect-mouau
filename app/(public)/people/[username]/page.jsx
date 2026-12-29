import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { ExploreBackButton } from "@/components/explore/ExploreBackButton";
import { Badge } from "@/components/ui/Badge";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { PublicProfileActions } from "@/components/profile/PublicProfileActions";
import { PublicProfileTabs } from "@/components/profile/PublicProfileTabs";
import { ProfileHeaderMedia } from "@/components/profile/ProfileHeaderMedia";
import { SellerStarRating } from "@/components/marketplace/SellerStarRating";
import {
  getPersonByUsername,
  getArticles,
  getMarketplaceListings,
  getSellerReviewsForPerson,
  getServices,
} from "@/lib/data/publicQueries";
import { initials } from "@/lib/utils/format";
import { formatMemberSince } from "@/lib/utils/auth";
import { computeSellerReviewSummary } from "@/lib/utils/sellerRating";
import {
  CalendarIcon,
  CheckCircleIcon,
  GraduationCapIcon,
  MapPinIcon,
} from "@/components/ui/Icons";

export async function generateMetadata({ params }) {
  const { username } = await params;
  const person = await getPersonByUsername(username);
  if (!person) return { title: "Profile Not Found" };
  return {
    title: `${person.full_name} (@${person.username})`,
    description: person.bio || `${person.full_name} on MOUAU Connect`,
  };
}

export default async function PersonDetailPage({ params, searchParams }) {
  const { username } = await params;
  const sp = (await searchParams) || {};
  const fromSource = String(sp?.from || "").trim().toLowerCase();
  const peerParam = String(sp?.peer || "").trim();
  const person = await getPersonByUsername(username);
  if (!person) notFound();

  const [articles, allMarketplace, allServices, sellerReviews] = await Promise.all([
    getArticles({ authorUsername: person.username }),
    getMarketplaceListings(),
    getServices(),
    getSellerReviewsForPerson(person),
  ]);

  const lowerUsername = String(person.username || "").toLowerCase();
  const marketplaceListings = allMarketplace.filter(
    (item) =>
      (item.seller_username &&
        item.seller_username.toLowerCase() === lowerUsername) ||
      (person.id && item.seller_id && item.seller_id === person.id)
  );
  const services = allServices.filter(
    (sv) =>
      (sv.provider_username &&
        sv.provider_username.toLowerCase() === lowerUsername) ||
      (person.id && sv.provider_id && sv.provider_id === person.id)
  );

  const category = person.account_category || person.role || "Community Member";
  const affiliation = [person.faculty || person.college, person.department]
    .filter(Boolean)
    .join(" · ");
  const memberSince = formatMemberSince(person.created_at);

  // Strip any non-public fields before passing to client tabs component
  const publicPerson = {
    id: person.id,
    username: person.username,
    full_name: person.full_name,
    bio: person.bio || "",
    campus_location: person.campus_location || "",
    level: person.level || "",
    interests: Array.isArray(person.interests) ? person.interests : [],
  };

  const cameFromChat = fromSource === "chat";
  const chatPeer = peerParam || person.username || "";
  const chatReturnHref = chatPeer
    ? `/dashboard/messages?to=${encodeURIComponent(chatPeer)}`
    : "/dashboard/messages";

  return (
    <div className="space-y-8">
      {cameFromChat ? (
        <ExploreBackButton
          forceHref={chatReturnHref}
          fallbackHref={chatReturnHref}
          label="Back to Chat"
        />
      ) : (
        <ExploreBackButton fallbackHref="/people" label="Back to People" />
      )}
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          cameFromChat
            ? { label: "Chats", href: chatReturnHref }
            : { label: "People", href: "/people" },
          { label: person.full_name },
        ]}
      />

      <ProfileHeaderMedia
        fullName={person.full_name}
        username={person.username}
        avatarUrl={person.avatar_url}
        coverUrl={person.cover_url}
        initialsText={initials(person.full_name)}
        infoSlot={
          <div className="pt-1 sm:pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
                {person.full_name}
              </h1>
              {(person.is_verified || person.kyc_status === "approved") && (
                <VerifiedBadge label="Verified" size="sm" />
              )}
              <Badge variant="brand">{category}</Badge>
              {person.is_public === false && (
                <Badge variant="gold">Private Profile</Badge>
              )}
            </div>

            {person.username && (
              <p className="mt-0.5 text-xs font-medium text-brand-400">
                @{person.username}
              </p>
            )}

            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
              {affiliation && (
                <span className="inline-flex items-center gap-1.5 text-slate-300">
                  <GraduationCapIcon className="h-3.5 w-3.5 text-slate-500" />
                  <span>
                    {affiliation}
                    {person.level ? ` (${person.level})` : ""}
                  </span>
                </span>
              )}
              {person.campus_location && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPinIcon className="h-3.5 w-3.5 text-slate-500" />
                  <span>{person.campus_location}</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <CalendarIcon className="h-3.5 w-3.5 text-slate-500" />
                <span>Joined {formatMemberSince(person.created_at)}</span>
              </span>
            </div>

            <div className="mt-2.5">
              {(() => {
                const summary = computeSellerReviewSummary(sellerReviews);
                return (
                  <SellerStarRating
                    count={summary.count}
                    averageRating={summary.averageRating}
                  />
                );
              })()}
            </div>
          </div>
        }
        actionsSlot={
          <div className="pt-1 sm:pt-3">
            <PublicProfileActions person={person} />
          </div>
        }
      />

      <PublicProfileTabs
        person={publicPerson}
        category={category}
        affiliation={affiliation}
        memberSince={memberSince}
        marketplaceListings={marketplaceListings}
        services={services}
        articles={articles}
        initialReviews={sellerReviews}
      />
    </div>
  );
}
