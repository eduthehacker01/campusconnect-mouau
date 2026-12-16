import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { ExploreBackButton } from "@/components/explore/ExploreBackButton";
import { Badge } from "@/components/ui/Badge";
import { ProtectedActionButton } from "@/components/auth/ProtectedActionButton";
import { BloggerFollowButton } from "@/components/bloggers/BloggerFollowButton";
import { ArticleCard } from "@/components/cards/PublicCards";
import { getArticleBySlug } from "@/lib/data/publicQueries";
import { formatDateShort } from "@/lib/utils/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const { article } = await getArticleBySlug(slug);
  if (!article) return { title: "Article Not Found" };
  return {
    title: article.title,
    description: article.excerpt,
  };
}

export default async function BlogArticleDetailPage({ params }) {
  const { slug } = await params;
  const { article, moreArticles } = await getArticleBySlug(slug);
  if (!article) notFound();

  const paragraphs = Array.isArray(article.content)
    ? article.content
    : String(article.content || "")
        .split("\n\n")
        .filter(Boolean);

  return (
    <div className="space-y-8">
      <ExploreBackButton fallbackHref="/bloggers" label="Back to Bloggers" />
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Bloggers", href: "/bloggers" },
          { label: article.title },
        ]}
      />

      <article className="mx-auto max-w-3xl space-y-6 rounded-3xl border border-white/[0.08] bg-forest-900/90 p-6 sm:p-10 shadow-xl">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="gold">{article.category}</Badge>
          <Badge variant={article.author_verified ? "verified" : "brand"}>
            {article.author_verified && "✔ "}{article.author_verified ? "Verified Blogger" : "Blogger"}
          </Badge>
          <span className="text-xs text-slate-400">
            {article.read_time_mins} min read •{" "}
            {Number(article.read_count).toLocaleString()} reads
          </span>
        </div>

        <h1 className="text-2xl font-black leading-tight text-white sm:text-4xl">
          {article.title}
        </h1>

        {article.cover_image_url && (
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-forest-950/60">
            <img
              src={article.cover_image_url}
              alt={article.title}
              className="max-h-[420px] w-full object-cover"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-white/[0.08] py-4 text-xs">
          <div>
            <p className="text-slate-300">
              Written by{" "}
              {article.author_is_blogger ? (
                <Link href={`/bloggers/${encodeURIComponent(article.author_username)}`} className="font-extrabold text-brand-400 hover:text-brand-300 hover:underline">
                  {article.author_name}
                </Link>
              ) : (
                <span className="font-extrabold text-brand-400">{article.author_name}</span>
              )}
            </p>
            <p className="mt-0.5 text-brand-300/70">
              Published {formatDateShort(article.published_at)}
            </p>
          </div>
          {article.author_is_blogger && <BloggerFollowButton
            username={article.author_username}
            displayName={article.author_name}
            nextPath={`/bloggers/articles/${article.slug}`}
            followLabel="Follow Author"
            promptMessage="Join MOUAU Connect to follow campus bloggers and never miss an article."
            showCount={false}
          />}
        </div>

        <div className="space-y-4 text-sm sm:text-base leading-relaxed text-slate-300">
          {paragraphs.map((para, idx) => (
            <p key={idx}>{para}</p>
          ))}
        </div>

        <div className="border-t border-white/[0.08] pt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-400">
            Have thoughts on this article?
          </p>
          <ProtectedActionButton
            promptTitle="Comment on This Article"
            promptMessage="Create a free MOUAU Connect account to write comments and join the conversation."
            className="rounded-xl border border-white/[0.12] bg-forest-950/80 px-4 py-2 text-xs font-bold text-brand-100 transition hover:border-white/25 hover:text-white"
          >
            💬 Write a Comment
          </ProtectedActionButton>
        </div>
      </article>

      {moreArticles.length > 0 && (
        <section className="mx-auto max-w-3xl">
          <h2 className="mb-4 text-lg font-bold tracking-tight text-white">
            More Public Articles
          </h2>
          <div className="grid gap-5 sm:grid-cols-2">
            {moreArticles.map((art) => (
              <ArticleCard key={art.id} article={art} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
