import Link from "next/link";
import { notFound } from "next/navigation";
import { ExploreBackButton } from "@/components/explore/ExploreBackButton";
import { Badge } from "@/components/ui/Badge";
import { BloggerFollowButton } from "@/components/bloggers/BloggerFollowButton";
import {
  ArticleEngagementSection,
  ArticleReadCounter,
} from "@/components/bloggers/ArticleEngagementSection";
import { ArticleCard } from "@/components/cards/PublicCards";
import { getArticleBySlug } from "@/lib/data/publicQueries";
import { MediaSlideshow } from "@/components/media/MediaSlideshow";
import { extractBlogMedia, formatDateShort } from "@/lib/utils/format";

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

  const { mediaItems, cleanText } = extractBlogMedia(article);
  const paragraphs = Array.isArray(article.content)
    ? article.content
    : String(cleanText || "")
        .split("\n\n")
        .filter(Boolean);

  return (
    <div className="space-y-8">
      <ExploreBackButton fallbackHref="/bloggers" label="Back to Bloggers" />

      <article className="mx-auto max-w-3xl space-y-6 rounded-3xl border border-white/[0.08] bg-forest-900/90 p-6 sm:p-10 shadow-xl">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="gold">{article.category}</Badge>
          <Badge variant={article.author_verified ? "verified" : "brand"}>
            {article.author_verified && "✔ "}{article.author_verified ? "Verified Blogger" : "Blogger"}
          </Badge>
          <ArticleReadCounter
            articleId={article.id}
            readTimeMins={article.read_time_mins}
            initialReadCount={article.read_count}
          />
        </div>

        <h1 className="text-2xl font-black leading-tight text-white sm:text-4xl">
          {article.title}
        </h1>

        <MediaSlideshow
          mediaItems={mediaItems}
          alt={article.title}
          containerClassName="rounded-2xl border border-white/10 bg-forest-950/70"
          mediaHeightClass="h-[260px] w-full sm:h-[420px]"
          imageFitClass="object-contain"
        />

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

        <ArticleEngagementSection
          articleId={article.id}
          articleSlug={article.slug}
          articleAuthorId={article.author_id}
          initialLikesCount={article.likes_count || 0}
          initialCommentsCount={article.comments_count || 0}
        />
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
