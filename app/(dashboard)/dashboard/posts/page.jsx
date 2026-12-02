"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { fetchUserPosts, deleteCommunityPost } from "@/lib/data/socialClient";
import { Badge } from "@/components/ui/Badge";
import { ArrowRightIcon } from "@/components/ui/Icons";

export default function DashboardPostsPage() {
  const { user, showToast } = useAuthGate();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    if (!user?.id) return;
    fetchUserPosts(user.id).then((rows) => {
      if (!mounted) return;
      setPosts(rows);
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const handleDelete = async (postId) => {
    if (!user?.id) return;
    const { error } = await deleteCommunityPost(postId, user.id);
    if (error) {
      showToast(error);
      return;
    }
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    showToast("Post deleted.");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
            Published Discussions
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
            My Posts
          </h1>
        </div>
        <Link href="/communities" className="btn-primary">
          <span>Start a Discussion</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
      </div>

      {loading ? (
        <div className="surface-panel p-6 text-xs text-slate-400">
          Loading your posts…
        </div>
      ) : posts.length === 0 ? (
        <div className="surface-panel p-8 text-center">
          <p className="text-sm font-semibold text-white">
            You haven&apos;t published any community posts yet
          </p>
          <p className="mt-1.5 text-xs text-slate-400">
            Visit any MOUAU or Umudike community to share an update, question,
            or announcement.
          </p>
          <Link href="/communities" className="btn-primary mt-4 inline-flex">
            Browse Communities
          </Link>
        </div>
      ) : (
        <div className="space-y-3.5">
          {posts.map((post) => (
            <article key={post.id} className="surface-panel p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Link href={`/communities/${post.community_slug}`}>
                    <Badge variant="brand">{post.community_name}</Badge>
                  </Link>
                  <span className="text-[11px] text-slate-500">
                    {new Date(post.created_at).toLocaleString("en-NG", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(post.id)}
                  className="text-xs font-medium text-slate-500 transition hover:text-rose-400"
                >
                  Delete
                </button>
              </div>

              {post.title && (
                <h2 className="mt-2.5 text-sm font-semibold text-white">
                  {post.title}
                </h2>
              )}
              <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-slate-300 sm:text-sm">
                {post.content}
              </p>

              <div className="mt-3.5 flex items-center justify-between border-t border-white/[0.06] pt-3 text-xs text-slate-400">
                <span>
                  {post.likes_count || 0} likes · {post.comments_count || 0}{" "}
                  comments
                </span>
                <Link
                  href={`/communities/${post.community_slug}`}
                  className="font-medium text-brand-400 hover:text-brand-300"
                >
                  View in community →
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
