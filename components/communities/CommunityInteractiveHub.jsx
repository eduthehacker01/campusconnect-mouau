"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  getCommunityMembershipState,
  toggleCommunityMembership,
  fetchCommunityPosts,
  createCommunityPost,
  deleteCommunityPost,
  fetchUserLikedPostIds,
  togglePostLike,
  fetchPostComments,
  addPostComment,
} from "@/lib/data/socialClient";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import { INPUT_CLASS, initials } from "@/lib/utils/format";
import { Badge } from "@/components/ui/Badge";
import {
  AlertIcon,
  CheckCircleIcon,
  HeartIcon,
  MessageSquareIcon,
  PlusIcon,
  UsersIcon,
} from "@/components/ui/Icons";

function PostItem({
  post,
  isLiked,
  isAuthor,
  onToggleLike,
  onDelete,
  onCommentAdded,
}) {
  const { isAuthenticated, user, profile, openAuthPrompt, showToast } =
    useAuthGate();
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [submittingComment, setSubmittingComment] = useState(false);

  const loadComments = async () => {
    setLoadingComments(true);
    const rows = await fetchPostComments(post.id);
    setComments(rows);
    setLoadingComments(false);
  };

  const handleToggleComments = async () => {
    const next = !commentsOpen;
    setCommentsOpen(next);
    if (next && comments.length === 0) {
      await loadComments();
    }
  };

  const handleSubmitComment = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      openAuthPrompt({
        title: "Comment on Discussion",
        message:
          "Join MOUAU Connect to reply to community discussions and connect with members.",
        nextUrl: sanitizeNextUrl(`/communities/${post.community_slug}`, "/communities"),
      });
      return;
    }

    if (!commentText.trim()) return;
    setSubmittingComment(true);
    const { comment, error } = await addPostComment({
      postId: post.id,
      userId: user.id,
      authorName:
        profile?.full_name || user?.user_metadata?.full_name || "MOUAU Member",
      authorUsername: profile?.username || user?.user_metadata?.username || null,
      content: commentText,
    });
    setSubmittingComment(false);

    if (error) {
      showToast(error);
      return;
    }

    setComments((prev) => [...prev, comment]);
    setCommentText("");
    onCommentAdded(post.id);
  };

  return (
    <article className="surface-panel p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          {post.author_avatar_url ? (
            <img
              src={post.author_avatar_url}
              alt={post.author_name}
              className="h-9 w-9 rounded-lg object-cover"
            />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-brand-500/30 bg-brand-600/20 text-xs font-bold text-brand-300">
              {initials(post.author_name)}
            </div>
          )}
          <div>
            {post.author_username ? (
              <Link
                href={`/people/${post.author_username}`}
                className="text-xs font-semibold text-white transition hover:text-brand-300"
              >
                {post.author_name}
              </Link>
            ) : (
              <p className="text-xs font-semibold text-white">
                {post.author_name}
              </p>
            )}
            <p className="text-[11px] text-slate-500">
              {post.author_username ? `@${post.author_username} · ` : ""}
              {new Date(post.created_at).toLocaleString("en-NG", {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </p>
          </div>
        </div>

        {isAuthor && (
          <button
            type="button"
            onClick={() => onDelete(post.id)}
            className="text-[11px] font-medium text-slate-500 transition hover:text-rose-400"
          >
            Delete
          </button>
        )}
      </div>

      {post.title && (
        <h3 className="mt-3 text-sm font-semibold text-white">{post.title}</h3>
      )}
      <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-300">
        {post.content}
      </p>

      <div className="mt-4 flex items-center gap-2 border-t border-white/[0.06] pt-3">
        <button
          type="button"
          onClick={() => onToggleLike(post.id)}
          aria-label={isLiked ? "Unlike post" : "Like post"}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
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
          <span className="tabular-nums text-[11px]">({post.likes_count || 0})</span>
        </button>

        <button
          type="button"
          onClick={handleToggleComments}
          aria-label="Toggle comments"
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-white/20 hover:text-white"
        >
          <MessageSquareIcon className="h-3.5 w-3.5 text-slate-400" />
          <span className="tabular-nums text-[11px]">({post.comments_count || 0})</span>
        </button>
      </div>

      {commentsOpen && (
        <div className="mt-4 space-y-3 border-t border-white/[0.06] pt-4">
          {loadingComments ? (
            <p className="text-xs text-slate-400">Loading comments…</p>
          ) : comments.length === 0 ? (
            <p className="text-xs text-slate-500">
              No comments yet. Start the conversation below.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {comments.map((c) => (
                <li
                  key={c.id}
                  className="rounded-lg border border-white/[0.06] bg-forest-950/70 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-200">
                      {c.author_name}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {new Date(c.created_at).toLocaleDateString("en-NG", {
                        day: "2-digit",
                        month: "short",
                      })}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-300">{c.content}</p>
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={handleSubmitComment} className="flex gap-2">
            <input
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder={
                isAuthenticated
                  ? "Write a reply…"
                  : "Log in to reply to this discussion…"
              }
              className={`${INPUT_CLASS} py-2 text-xs`}
            />
            <button
              type="submit"
              disabled={submittingComment}
              className="btn-primary shrink-0 px-4 py-2"
            >
              {submittingComment ? "…" : "Reply"}
            </button>
          </form>
        </div>
      )}
    </article>
  );
}

export function CommunityInteractiveHub({ community }) {
  const { isAuthenticated, user, profile, openAuthPrompt, showToast } =
    useAuthGate();

  const [isMember, setIsMember] = useState(false);
  const [extraMembers, setExtraMembers] = useState(0);
  const [joining, setJoining] = useState(false);

  const [posts, setPosts] = useState([]);
  const [likedIds, setLikedIds] = useState(new Set());
  const [loadingPosts, setLoadingPosts] = useState(true);

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState("");

  const loadData = useCallback(async () => {
    setLoadingPosts(true);
    const [memState, fetchedPosts] = await Promise.all([
      getCommunityMembershipState(user?.id || null, community.slug),
      fetchCommunityPosts(community.slug),
    ]);
    setIsMember(memState.isMember);
    setExtraMembers(memState.extraMembers);
    setPosts(fetchedPosts);

    if (user?.id && fetchedPosts.length > 0) {
      const liked = await fetchUserLikedPostIds(
        user.id,
        fetchedPosts.map((p) => p.id)
      );
      setLikedIds(liked);
    } else {
      setLikedIds(new Set());
    }
    setLoadingPosts(false);
  }, [user?.id, community.slug]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleJoinToggle = async () => {
    if (!isAuthenticated) {
      openAuthPrompt({
        title: `Join ${community.name}`,
        message:
          "Create a free MOUAU Connect account to join communities, publish posts, and comment on discussions.",
        nextUrl: sanitizeNextUrl(`/communities/${community.slug}`, "/communities"),
      });
      return;
    }

    setJoining(true);
    const { isMember: next, error } = await toggleCommunityMembership(
      user.id,
      community.slug,
      community.name
    );
    setJoining(false);
    if (error) {
      showToast(error);
      return;
    }
    setIsMember(next);
    setExtraMembers((n) => (next ? n + 1 : Math.max(0, n - 1)));
    showToast(
      next ? `Joined ${community.name}!` : `Left ${community.name}.`
    );
  };

  const handlePublishPost = async (e) => {
    e.preventDefault();
    setPostError("");

    if (!isAuthenticated) {
      openAuthPrompt({
        title: `Post in ${community.name}`,
        message:
          "Sign up or log in to publish discussions and engage with MOUAU & Umudike community members.",
        nextUrl: sanitizeNextUrl(`/communities/${community.slug}`, "/communities"),
      });
      return;
    }

    if (content.trim().length < 4) {
      setPostError("Please write at least a short message before posting.");
      return;
    }

    setPosting(true);
    const { post, error } = await createCommunityPost({
      userId: user.id,
      authorName:
        profile?.full_name || user?.user_metadata?.full_name || "MOUAU Member",
      authorUsername: profile?.username || user?.user_metadata?.username || null,
      authorAvatarUrl: profile?.avatar_url || null,
      communitySlug: community.slug,
      communityName: community.name,
      title,
      content,
    });
    setPosting(false);

    if (error) {
      setPostError(error);
      return;
    }

    setPosts((prev) => [post, ...prev]);
    setTitle("");
    setContent("");
    showToast("Discussion published!");
  };

  const handleToggleLike = async (postId) => {
    if (!isAuthenticated) {
      openAuthPrompt({
        title: "Like this post",
        message: "Join MOUAU Connect to like and interact with community posts.",
        nextUrl: sanitizeNextUrl(`/communities/${community.slug}`, "/communities"),
      });
      return;
    }

    const { liked, error } = await togglePostLike(postId, user.id);
    if (error) {
      showToast(error);
      return;
    }

    setLikedIds((prev) => {
      const next = new Set(prev);
      if (liked) next.add(postId);
      else next.delete(postId);
      return next;
    });

    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              likes_count: liked
                ? (p.likes_count || 0) + 1
                : Math.max(0, (p.likes_count || 0) - 1),
            }
          : p
      )
    );
  };

  const handleDeletePost = async (postId) => {
    if (!user?.id) return;
    const { error } = await deleteCommunityPost(postId, user.id);
    if (error) {
      showToast(error);
      return;
    }
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    showToast("Post deleted.");
  };

  const handleCommentAdded = (postId) => {
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, comments_count: (p.comments_count || 0) + 1 }
          : p
      )
    );
  };

  const totalMembers = Number(community.member_count || 0) + extraMembers;

  return (
    <div className="space-y-6">
      {/* Community Header Card */}
      <section className="surface-panel p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="brand">{community.category}</Badge>
              <Badge variant="subtle">
                <UsersIcon className="h-3 w-3" />
                {totalMembers.toLocaleString()} Members
              </Badge>
              <Badge variant="subtle">{community.campus_location}</Badge>
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {community.name}
            </h1>
            <p className="mt-1 text-xs font-medium text-slate-400">
              Admin: <span className="text-slate-200">{community.admin_name}</span>
            </p>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              {community.description}
            </p>
          </div>

          <button
            type="button"
            onClick={handleJoinToggle}
            disabled={joining}
            className={isMember ? "btn-secondary px-5 py-2.5" : "btn-primary px-5 py-2.5"}
          >
            {isMember ? (
              <>
                <CheckCircleIcon className="h-4 w-4 text-brand-400" />
                <span>Joined Community</span>
              </>
            ) : (
              <>
                <PlusIcon className="h-4 w-4" />
                <span>Join Community</span>
              </>
            )}
          </button>
        </div>

        {community.latest_post_preview && (
          <div className="mt-6 rounded-xl border border-brand-500/20 bg-brand-600/[0.06] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              Pinned Topic
            </p>
            <p className="mt-1 text-sm text-slate-200">
              {community.latest_post_preview}
            </p>
          </div>
        )}
      </section>

      {/* Post Composer */}
      <form
        onSubmit={handlePublishPost}
        className="surface-panel space-y-3 p-5"
        noValidate
      >
        <h2 className="text-sm font-semibold text-white">
          Start a Discussion
        </h2>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Topic title (optional)"
          maxLength={120}
          className={INPUT_CLASS}
        />
        <textarea
          rows={3}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={`Share an update, question, or idea with ${community.name}…`}
          maxLength={1200}
          className={INPUT_CLASS}
        />

        {postError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
          >
            <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{postError}</span>
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] text-slate-500">
            {isAuthenticated
              ? "Posting publicly in this community."
              : "Browsing is open to everyone — sign in to publish."}
          </p>
          <button
            type="submit"
            disabled={posting}
            className="btn-primary px-5"
          >
            {posting ? "Publishing…" : "Publish Post"}
          </button>
        </div>
      </form>

      {/* Community Discussions Feed */}
      <section className="space-y-4">
        <h2 className="text-base font-bold tracking-tight text-white">
          Community Discussions ({posts.length})
        </h2>

        {loadingPosts ? (
          <div className="surface-panel p-6 text-center text-xs text-slate-400">
            Loading discussions…
          </div>
        ) : posts.length === 0 ? (
          <div className="surface-panel p-8 text-center">
            <p className="text-sm font-semibold text-white">
              No discussions posted yet
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Be the first member to start a conversation in {community.name}.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {posts.map((post) => (
              <PostItem
                key={post.id}
                post={post}
                isLiked={likedIds.has(post.id)}
                isAuthor={Boolean(user?.id && post.author_id === user.id)}
                onToggleLike={handleToggleLike}
                onDelete={handleDeletePost}
                onCommentAdded={handleCommentAdded}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
