import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { Badge } from "@/components/ui/Badge";
import { ArticleCard } from "@/components/cards/PublicCards";
import { PublicProfileActions } from "@/components/profile/PublicProfileActions";
import { getPersonByUsername, getArticles } from "@/lib/data/publicQueries";
import { initials } from "@/lib/utils/format";
import { formatMemberSince } from "@/lib/utils/auth";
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

export default async function PersonDetailPage({ params }) {
  const { username } = await params;
  const person = await getPersonByUsername(username);
  if (!person) notFound();

  const articles = await getArticles({ authorUsername: person.username });
  const category = person.account_category || person.role || "Community Member";
  const affiliation = [person.faculty || person.college, person.department]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="space-y-8">
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "People", href: "/people" },
          { label: person.full_name },
        ]}
      />

      <section className="surface-panel overflow-hidden">
        {/* Cover Image Banner */}
        <div className="relative h-36 bg-gradient-to-r from-brand-950 via-forest-800 to-forest-900 sm:h-48">
          {person.cover_url && (
            <img
              src={person.cover_url}
              alt={`${person.full_name} cover`}
              className="h-full w-full object-cover"
            />
          )}
        </div>

        <div className="p-6 sm:p-8">
          <div className="-mt-14 flex flex-col gap-5 sm:-mt-16 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
              {person.avatar_url ? (
                <img
                  src={person.avatar_url}
                  alt={person.full_name}
                  className="h-24 w-24 shrink-0 rounded-2xl border-4 border-forest-900 object-cover shadow-lg"
                />
              ) : (
                <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl border-4 border-forest-900 bg-brand-600/25 text-2xl font-bold text-brand-300 shadow-lg">
                  {initials(person.full_name)}
                </div>
              )}

              <div className="pb-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-bold tracking-tight text-white">
                    {person.full_name}
                  </h1>
                  {person.is_verified && (
                    <Badge variant="verified">
                      <CheckCircleIcon className="h-3 w-3" />
                      Verified
                    </Badge>
                  )}
                  <Badge variant="brand">{category}</Badge>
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
              </div>
            </div>

            <PublicProfileActions person={person} />
          </div>

          {person.bio && (
            <div className="mt-6 border-t border-white/[0.08] pt-5">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
                About
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">
                {person.bio}
              </p>
            </div>
          )}

          {Array.isArray(person.interests) && person.interests.length > 0 && (
            <div className="mt-5">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
                Interests
              </h2>
              <div className="mt-2 flex flex-wrap gap-2">
                {person.interests.map((tag) => (
                  <Badge key={tag} variant="subtle">
                    #{tag}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {articles.length > 0 && (
        <section>
          <h2 className="mb-4 text-lg font-bold tracking-tight text-white">
            Published Articles by {person.full_name}
          </h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {articles.map((art) => (
              <ArticleCard key={art.id} article={art} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
