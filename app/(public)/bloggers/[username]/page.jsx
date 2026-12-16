import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { ExploreBackButton } from "@/components/explore/ExploreBackButton";
import { Badge } from "@/components/ui/Badge";
import { BloggerFollowButton } from "@/components/bloggers/BloggerFollowButton";
import { ArticleCard } from "@/components/cards/PublicCards";
import { getPersonByUsername, getArticles } from "@/lib/data/publicQueries";
import { initials } from "@/lib/utils/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { username } = await params;
  const blogger = await getPersonByUsername(username);
  if (!blogger) return { title: "Blogger Not Found" };
  return {
    title: `${blogger.full_name} — Blogger Profile`,
    description: blogger.bio,
  };
}

export default async function BloggerProfilePage({ params }) {
  const { username } = await params;
  const blogger = await getPersonByUsername(username);
  if (!blogger) notFound();

  const articles = await getArticles({ authorUsername: blogger.username });

  return (
    <div className="space-y-8">
      <ExploreBackButton fallbackHref="/bloggers" label="Back to Bloggers" />
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Bloggers", href: "/bloggers" },
          { label: blogger.full_name },
        ]}
      />

      <section className="surface-panel p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-brand-600 text-xl font-black text-white">
              {initials(blogger.full_name)}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-white">
                  {blogger.full_name}
                </h1>
                {blogger.is_verified_blogger && (
                  <Badge variant="verified">✔ Verified Blogger</Badge>
                )}
                {blogger.is_popular_blogger && (
                  <Badge variant="goldSubtle">🔥 Popular</Badge>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-300">
                {blogger.department} • {blogger.campus_location}
              </p>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300">
                {blogger.bio}
              </p>
            </div>
          </div>

          <BloggerFollowButton
            username={blogger.username}
            displayName={blogger.full_name}
            nextPath={`/bloggers/${blogger.username}`}
            followLabel="Follow Blogger"
            promptMessage="Join MOUAU Connect to follow bloggers and get notified whenever new articles are published."
          />
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-lg font-bold tracking-tight text-white">
          Articles by {blogger.full_name} ({articles.length})
        </h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {articles.map((article) => (
            <ArticleCard key={article.id} article={article} />
          ))}
        </div>
      </section>
    </div>
  );
}
