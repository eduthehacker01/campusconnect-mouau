"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  broadcastBlogEngagementUpdate,
  broadcastUserNotificationPing,
} from "@/lib/data/socialRealtime";
import { INPUT_CLASS } from "@/lib/utils/format";
import { ReportListingButton } from "@/components/ui/ReportListingButton";
import { HeartIcon, MessageSquareIcon } from "@/components/ui/Icons";

async function getAccessToken() {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return "";
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token || "";
}

export function ArticleReadCounter({
  articleId,
  readTimeMins = 1,
  initialReadCount = 0,
}) {
  const [readCount, setReadCount] = useState(Number(initialReadCount || 0));

  useEffect(() => {
    setReadCount(Number(initialReadCount || 0));
  }, [initialReadCount]);

  useEffect(() => {
    if (!articleId || typeof window === "undefined") return;
    const key = `mouau_blog_read_${articleId}`;
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
    } catch {}

    let active = true;
    fetch("/api/blogs/engagement", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "track_read", articleId }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && typeof json?.readCount === "number") {
          setReadCount(json.readCount);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [articleId]);

  return (
    <span className="text-xs text-slate-400">
      {readTimeMins} min read • {readCount.toLocaleString()}{" "}
      {readCount === 1 ? "read" : "reads"}
    </span>
  );
}

export function ArticleEngagementSection({
  articleId,
  articleSlug,
  articleAuthorId = null,
  initialLikesCount = 0,
  initialCommentsCount = 0,
}) {
  const { user, isAuthenticated, openAuthPrompt, showToast } = useAuthGate();

  const [likesCount, setLikesCount] = useState(Number(initialLikesCount || 0));
  const [articleLiked, setArticleLiked] = useState(false);
  const [togglingArticleLike, setTogglingArticleLike] = useState(false);

  const [comments, setComments] = useState([]);
  const [likedCommentIds, setLikedCommentIds] = useState(() => new Set());
  const [loading, setLoading] = useState(true);

  const [commentText, setCommentText] = useState("");
  const [replyingTo, setReplyingTo] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const inputRef = useRef(null);

  const nextPath = `/bloggers/articles/${articleSlug}`;

  const loadEngagement = useCallback(async () => {
    if (!articleId) {
      setLoading(false);
      return;
    }
    try {
      const token = await getAccessToken();
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(
        `/api/blogs/engagement?articleId=${encodeURIComponent(articleId)}`,
        { headers, cache: "no-store" }
      );
      const json = await res.json();
      if (!res.ok) return;
      setLikesCount(Number(json.likesCount || 0));
      setArticleLiked(Boolean(json.articleLikedByMe));
      setComments(Array.isArray(json.comments) ? json.comments : []);
      setLikedCommentIds(
        new Set(Array.isArray(json.likedCommentIds) ? json.likedCommentIds : [])
      );
    } catch {
      // Keep UI functional even if transient fetch fails.
    } finally {
      setLoading(false);
    }
  }, [articleId, user?.id]);

  useEffect(() => {
    loadEngagement();
  }, [loadEngagement]);

  useEffect(() => {
    if (!articleId) return undefined;

    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      loadEngagement();
    }, 4500);

    const handleWake = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        loadEngagement();
      }
    };
    window.addEventListener("focus", handleWake);
    document.addEventListener("visibilitychange", handleWake);

    const supabase = getSupabaseBrowserClient();
    let blogChannel = null;
    try {
      if (supabase) {
        blogChannel = supabase
          .channel(`blog-engagement:${articleId}`)
          .on("broadcast", { event: "engagement_update" }, () => {
            loadEngagement();
          })
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "blog_article_likes",
              filter: `article_id=eq.${articleId}`,
            },
            () => {
              loadEngagement();
            }
          )
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "blog_article_comments",
              filter: `article_id=eq.${articleId}`,
            },
            () => {
              loadEngagement();
            }
          )
          .subscribe();
      }
    } catch {
      blogChannel = null;
    }

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", handleWake);
      document.removeEventListener("visibilitychange", handleWake);
      if (supabase && blogChannel) {
        try {
          supabase.removeChannel(blogChannel);
        } catch {}
      }
    };
  }, [articleId, loadEngagement]);

  const orderedComments = useMemo(() => {
    if (!comments.length) return [];
    const byId = new Map(comments.map((c) => [c.id, c]));
    const repliesByParent = new Map();
    const roots = [];

    for (const c of comments) {
      if (c.parent_comment_id && byId.has(c.parent_comment_id)) {
        // Group all descendants under their top-level thread root for clean 1-level nesting
        let rootId = c.parent_comment_id;
        let safety = 0;
        while (safety < 10) {
          const parent = byId.get(rootId);
          if (!parent?.parent_comment_id || !byId.has(parent.parent_comment_id)) {
            break;
          }
          rootId = parent.parent_comment_id;
          safety += 1;
        }
        const list = repliesByParent.get(rootId) || [];
        list.push(c);
        repliesByParent.set(rootId, list);
      } else {
        roots.push(c);
      }
    }

    const flattened = [];
    for (const root of roots) {
      flattened.push({ comment: root, isReply: false });
      const children = repliesByParent.get(root.id) || [];
      for (const child of children) {
        flattened.push({
          comment: child,
          isReply: true,
          replyTarget: byId.get(child.parent_comment_id) || root,
        });
      }
    }
    return flattened;
  }, [comments]);

  const promptAuth = (title, message) => {
    openAuthPrompt({ title, message, nextUrl: nextPath });
  };

  const handleToggleArticleLike = async () => {
    if (!isAuthenticated || !user?.id) {
      promptAuth(
        "Like This Article",
        "Sign in or create a free MOUAU Connect account to like blog posts."
      );
      return;
    }
    if (togglingArticleLike) return;

    const prevLiked = articleLiked;
    const prevCount = likesCount;
    setArticleLiked(!prevLiked);
    setLikesCount(prevLiked ? Math.max(0, prevCount - 1) : prevCount + 1);
    setTogglingArticleLike(true);

    try {
      const token = await getAccessToken();
      const res = await fetch("/api/blogs/engagement", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: "toggle_article_like",
          articleId,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setArticleLiked(prevLiked);
        setLikesCount(prevCount);
        showToast(json.error || "Could not update like.");
        return;
      }
      setArticleLiked(Boolean(json.liked));
      if (typeof json.likesCount === "number") {
        setLikesCount(json.likesCount);
      }
      broadcastBlogEngagementUpdate(articleId, { kind: "article_like" });
      if (json.liked && articleAuthorId && articleAuthorId !== user.id) {
        broadcastUserNotificationPing([articleAuthorId], { kind: "blog_like" });
      }
    } catch {
      setArticleLiked(prevLiked);
      setLikesCount(prevCount);
      showToast("Could not update like right now.");
    } finally {
      setTogglingArticleLike(false);
    }
  };

  const handleFocusCommentBox = () => {
    if (!isAuthenticated) {
      promptAuth(
        "Comment on This Article",
        "Create a free MOUAU Connect account to write comments and reply to discussions."
      );
      return;
    }
    inputRef.current?.focus();
    inputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const handleSubmitComment = async (e) => {
    e.preventDefault();
    if (!isAuthenticated || !user?.id) {
      promptAuth(
        "Comment on This Article",
        "Create a free MOUAU Connect account to write comments and reply to discussions."
      );
      return;
    }

    const clean = commentText.trim();
    if (!clean) {
      showToast("Write a comment first.");
      return;
    }

    setSubmitting(true);
    try {
      const token = await getAccessToken();
      const res = await fetch("/api/blogs/engagement", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: "add_comment",
          articleId,
          content: clean,
          parentCommentId: replyingTo?.id || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.comment) {
        showToast(json.error || "Could not post comment.");
        return;
      }

      setComments((prev) => [...prev, json.comment]);
      broadcastBlogEngagementUpdate(articleId, { kind: "blog_comment" });
      broadcastUserNotificationPing(
        [articleAuthorId, replyingTo?.author_id].filter((id) => id && id !== user.id),
        { kind: "blog_comment" }
      );
      setCommentText("");
      setReplyingTo(null);
      showToast(replyingTo ? "Reply posted" : "Comment posted");
    } catch {
      showToast("Could not post comment right now.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleCommentLike = async (commentId) => {
    if (!isAuthenticated || !user?.id) {
      promptAuth(
        "Like Comment",
        "Sign in or create a free MOUAU Connect account to like comments."
      );
      return;
    }

    const wasLiked = likedCommentIds.has(commentId);
    setLikedCommentIds((prev) => {
      const next = new Set(prev);
      if (wasLiked) next.delete(commentId);
      else next.add(commentId);
      return next;
    });
    setComments((prev) =>
      prev.map((c) =>
        c.id === commentId
          ? {
              ...c,
              likes_count: wasLiked
                ? Math.max(0, Number(c.likes_count || 0) - 1)
                : Number(c.likes_count || 0) + 1,
            }
          : c
      )
    );

    try {
      const token = await getAccessToken();
      const res = await fetch("/api/blogs/engagement", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: "toggle_comment_like",
          articleId,
          commentId,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setLikedCommentIds((prev) => {
          const next = new Set(prev);
          if (wasLiked) next.add(commentId);
          else next.delete(commentId);
          return next;
        });
        setComments((prev) =>
          prev.map((c) =>
            c.id === commentId
              ? {
                  ...c,
                  likes_count: wasLiked
                    ? Number(c.likes_count || 0) + 1
                    : Math.max(0, Number(c.likes_count || 0) - 1),
                }
              : c
          )
        );
        showToast(json.error || "Could not update comment like.");
        return;
      }

      if (typeof json.likesCount === "number") {
        setComments((prev) =>
          prev.map((c) =>
            c.id === commentId ? { ...c, likes_count: json.likesCount } : c
          )
        );
      }
    } catch {
      showToast("Could not update comment like right now.");
    }
  };

  const handleDeleteComment = async (commentId) => {
    if (!isAuthenticated || !user?.id) return;
    try {
      const token = await getAccessToken();
      const res = await fetch("/api/blogs/engagement", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: "delete_comment",
          articleId,
          commentId,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error || "Could not delete comment.");
        return;
      }
      setComments((prev) =>
        prev.filter((c) => c.id !== commentId && c.parent_comment_id !== commentId)
      );
      if (replyingTo?.id === commentId) setReplyingTo(null);
      showToast("Comment removed");
    } catch {
      showToast("Could not remove comment.");
    }
  };

  const commentCountDisplay = loading
    ? Number(initialCommentsCount || 0)
    : comments.length;

  return (
    <div className="space-y-5 border-t border-white/[0.08] pt-5">
      {/* Article Like & Comment Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleToggleArticleLike}
            disabled={togglingArticleLike}
            aria-label={articleLiked ? "Unlike this article" : "Like this article"}
            aria-pressed={articleLiked}
            className={`inline-flex min-h-10 items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition active:scale-95 ${
              articleLiked
                ? "border-rose-500/45 bg-rose-500/15 text-rose-300"
                : "border-white/[0.12] bg-forest-950/80 text-slate-200 hover:border-rose-500/35 hover:text-white"
            }`}
          >
            <HeartIcon
              className={`h-4 w-4 ${
                articleLiked ? "fill-rose-500 text-rose-500" : "text-slate-400"
              }`}
            />
            <span>{articleLiked ? "Liked" : "Like"}</span>
            <span className="tabular-nums text-[11px] opacity-85">
              {likesCount}
            </span>
          </button>

          <button
            type="button"
            onClick={handleFocusCommentBox}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/[0.12] bg-forest-950/80 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-brand-500/40 hover:text-white active:scale-95"
          >
            <MessageSquareIcon className="h-4 w-4 text-brand-400" />
            <span>Write a Comment</span>
            <span className="tabular-nums text-[11px] text-slate-400">
              {commentCountDisplay}
            </span>
          </button>
        </div>

        <p className="text-xs text-slate-400">
          Have thoughts on this article?
        </p>
      </div>

      {/* Comment / Reply Form */}
      <form onSubmit={handleSubmitComment} className="space-y-2.5">
        {replyingTo && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-brand-500/30 bg-brand-600/10 px-3.5 py-2 text-xs text-brand-200">
            <span className="truncate">
              Replying to <strong>{replyingTo.author_name}</strong>
            </span>
            <button
              type="button"
              onClick={() => setReplyingTo(null)}
              className="shrink-0 font-semibold text-rose-300 hover:underline"
            >
              Cancel
            </button>
          </div>
        )}

        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <textarea
            ref={inputRef}
            rows={2}
            maxLength={1500}
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            onFocus={() => {
              if (!isAuthenticated) {
                promptAuth(
                  "Comment on This Article",
                  "Create a free MOUAU Connect account to write comments and reply to discussions."
                );
              }
            }}
            placeholder={
              isAuthenticated
                ? replyingTo
                  ? `Write a reply to ${replyingTo.author_name}…`
                  : "Write a comment on this article…"
                : "Sign in to write a comment…"
            }
            className={`${INPUT_CLASS} min-h-[46px] flex-1 resize-y py-2.5 text-xs sm:text-sm`}
          />
          <button
            type="submit"
            disabled={submitting}
            className="btn-primary h-10 shrink-0 px-5 text-xs disabled:opacity-50"
          >
            {submitting
              ? "Posting…"
              : replyingTo
              ? "Post Reply"
              : "Post Comment"}
          </button>
        </div>
      </form>

      {/* Comments & Nested Replies List */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-white">
          Comments {commentCountDisplay}
        </h3>

        {loading ? (
          <p className="text-xs text-slate-400">Loading comments…</p>
        ) : orderedComments.length === 0 ? (
          <p className="rounded-xl border border-white/[0.06] bg-forest-950/60 px-4 py-3 text-xs text-slate-400">
            No comments yet. Be the first to share your thoughts!
          </p>
        ) : (
          <ul className="space-y-2.5">
            {orderedComments.map(({ comment: c, isReply, replyTarget }) => {
              const isLiked = likedCommentIds.has(c.id);
              const isArticleAuthor =
                Boolean(articleAuthorId) && c.author_id === articleAuthorId;
              const canDelete =
                Boolean(user?.id) &&
                (c.author_id === user.id || articleAuthorId === user.id);

              return (
                <li
                  key={c.id}
                  className={`rounded-xl border border-white/[0.08] bg-forest-950/75 p-3.5 text-xs ${
                    isReply ? "ml-5 border-l-2 border-l-brand-500/60 sm:ml-8" : ""
                  }`}
                >
                  {isReply && replyTarget && (
                    <p className="mb-1 text-[10px] font-medium text-brand-300">
                      Replying to {replyTarget.author_name}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {c.author_username ? (
                        <Link
                          href={`/people/${encodeURIComponent(c.author_username)}`}
                          className="font-semibold text-white hover:text-brand-300 hover:underline"
                        >
                          {c.author_name}
                        </Link>
                      ) : (
                        <span className="font-semibold text-white">
                          {c.author_name}
                        </span>
                      )}
                      {isArticleAuthor && (
                        <span className="rounded-full bg-brand-600/20 px-2 py-0.5 text-[10px] font-semibold text-brand-300">
                          Author
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400">
                      {new Date(c.created_at).toLocaleDateString("en-NG", {
                        day: "2-digit",
                        month: "short",
                      })}
                    </span>
                  </div>

                  <p className="mt-1.5 whitespace-pre-line leading-relaxed text-slate-200">
                    {c.content}
                  </p>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleCommentLike(c.id)}
                      aria-label={isLiked ? "Unlike comment" : "Like comment"}
                      aria-pressed={isLiked}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                        isLiked
                          ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                          : "border-white/[0.08] bg-white/[0.03] text-slate-300 hover:border-white/20 hover:text-white"
                      }`}
                    >
                      <HeartIcon
                        className={`h-3.5 w-3.5 ${
                          isLiked ? "fill-rose-500 text-rose-500" : "text-slate-400"
                        }`}
                      />
                      <span className="tabular-nums">{c.likes_count || 0}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (!isAuthenticated) {
                          promptAuth(
                            "Reply to Comment",
                            "Sign in to reply to comments on MOUAU Connect articles."
                          );
                          return;
                        }
                        setReplyingTo(c);
                        inputRef.current?.focus();
                        inputRef.current?.scrollIntoView({
                          behavior: "smooth",
                          block: "center",
                        });
                      }}
                      className="inline-flex items-center rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-white/20 hover:text-white"
                    >
                      Reply
                    </button>

                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDeleteComment(c.id)}
                        className="inline-flex items-center rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-rose-300 transition hover:border-rose-500/35 hover:bg-rose-500/10"
                      >
                        Delete
                      </button>
                    )}

                    <ReportListingButton
                      targetType="blog_comment"
                      targetId={c.id}
                      targetTitle={c.content?.slice(0, 80) || "Blog Comment"}
                      label="Report comment"
                      dialogTitle="Report This Comment"
                      iconOnly
                      className="ml-auto inline-flex items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] p-1.5 text-slate-400 transition hover:border-rose-500/30 hover:text-rose-300"
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
