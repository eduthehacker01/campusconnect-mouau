"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  getCommunityMembershipState,
  toggleCommunityMembership,
  fetchCommunityManagementState,
  fetchCommunityPosts,
  createCommunityPost,
  deleteCommunityPost,
  deleteCommunityPostViaApi,
  toggleCommunityPostPin,
  fetchUserLikedPostIds,
  togglePostLike,
  fetchPostComments,
  addPostComment,
  fetchUserLikedCommentIds,
  toggleCommentLike,
} from "@/lib/data/socialClient";
import { CommunitySettingsModal } from "@/components/communities/CommunitySettingsModal";
import { uploadChatMedia } from "@/lib/data/chatMediaClient";

function isVideoMediaUrl(url = "") {
  return /\.(mp4|webm|mov|m4v|ogg)(\?|#|$)/i.test(url);
}
import { sanitizeNextUrl } from "@/lib/utils/auth";
import { INPUT_CLASS, initials } from "@/lib/utils/format";
import { Badge } from "@/components/ui/Badge";
import { ReportListingButton } from "@/components/ui/ReportListingButton";
import {
  AlertIcon,
  CheckCircleIcon,
  HeartIcon,
  MessageSquareIcon,
  PenLineIcon,
  PinIcon,
  PlusIcon,
  UsersIcon,
} from "@/components/ui/Icons";

function PostItem({
  post,
  isLiked,
  isAuthor,
  isPinned = false,
  canModerate = false,
  pinBusy = false,
  feedTick = 0,
  onToggleLike,
  onTogglePin,
  onDelete,
  onCommentAdded,
}) {
  const { isAuthenticated, user, profile, openAuthPrompt, showToast } =
    useAuthGate();
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState([]);
  const [likedCommentIds, setLikedCommentIds] = useState(new Set());
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [replyingTo, setReplyingTo] = useState(null);
  const [commentImageFile, setCommentImageFile] = useState(null);
  const [commentImagePreview, setCommentImagePreview] = useState("");
  const [submittingComment, setSubmittingComment] = useState(false);
  const commentImageInputRef = useRef(null);
  const commentInputRef = useRef(null);

  const loadComments = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoadingComments(true);
    const rows = await fetchPostComments(post.id);
    setComments(rows);
    if (user?.id && rows.length > 0) {
      const liked = await fetchUserLikedCommentIds(
        user.id,
        rows.map((c) => c.id)
      );
      setLikedCommentIds(liked);
    } else {
      setLikedCommentIds(new Set());
    }
    if (!silent) setLoadingComments(false);
  }, [post.id, user?.id]);

  useEffect(() => {
    if (!commentsOpen) return undefined;
    loadComments({ silent: comments.length > 0 });
  }, [commentsOpen, feedTick, loadComments]);

  useEffect(() => {
    if (!commentsOpen) return undefined;
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      loadComments({ silent: true });
    }, 4000);
    return () => clearInterval(timer);
  }, [commentsOpen, loadComments]);

  const handleToggleComments = async () => {
    const next = !commentsOpen;
    setCommentsOpen(next);
    if (next && comments.length === 0) {
      await loadComments();
    }
  };

  const handleSelectCommentImage = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast("Only pictures can be attached to comments (no videos).");
      e.target.value = "";
      return;
    }
    if (commentImagePreview) URL.revokeObjectURL(commentImagePreview);
    setCommentImageFile(file);
    setCommentImagePreview(URL.createObjectURL(file));
    e.target.value = "";
  };

  const clearCommentImage = () => {
    if (commentImagePreview) URL.revokeObjectURL(commentImagePreview);
    setCommentImageFile(null);
    setCommentImagePreview("");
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

    if (!commentText.trim() && !commentImageFile) return;
    setSubmittingComment(true);

    let imageUrl = null;
    if (commentImageFile) {
      const { url, error: uploadError } = await uploadChatMedia(
        user.id,
        commentImageFile,
        {
          name: commentImageFile.name || "comment-image.jpg",
          fallbackExt: "jpg",
        }
      );
      if (uploadError) {
        setSubmittingComment(false);
        showToast(uploadError);
        return;
      }
      imageUrl = url || null;
    }

    const { comment, error } = await addPostComment({
      postId: post.id,
      userId: user.id,
      authorName:
        profile?.full_name || user?.user_metadata?.full_name || "MOUAU Member",
      authorUsername: profile?.username || user?.user_metadata?.username || null,
      content: commentText,
      imageUrl,
      parentCommentId: replyingTo?.id || null,
      communitySlug: post.community_slug,
    });
    setSubmittingComment(false);

    if (error) {
      showToast(error);
      return;
    }

    setComments((prev) => [...prev, comment]);
    setCommentText("");
    setReplyingTo(null);
    clearCommentImage();
    onCommentAdded(post.id);
  };

  const handleToggleCommentLike = async (commentId) => {
    if (!isAuthenticated) {
      openAuthPrompt({
        title: "Like this comment",
        message: "Join MOUAU Connect to like and interact with comments.",
        nextUrl: sanitizeNextUrl(`/communities/${post.community_slug}`, "/communities"),
      });
      return;
    }
    const { liked, error } = await toggleCommentLike(
      commentId,
      user.id,
      post.community_slug
    );
    if (error) {
      showToast(error);
      return;
    }
    setLikedCommentIds((prev) => {
      const next = new Set(prev);
      if (liked) next.add(commentId);
      else next.delete(commentId);
      return next;
    });
    setComments((prev) =>
      prev.map((c) =>
        c.id === commentId
          ? {
              ...c,
              likes_count: Math.max(
                0,
                (c.likes_count || 0) + (liked ? 1 : -1)
              ),
            }
          : c
      )
    );
  };

  return (
    <article
      className={`surface-panel p-5 ${
        isPinned ? "border-brand-500/40 bg-brand-600/[0.04]" : ""
      }`}
    >
      {isPinned && (
        <div className="mb-3 flex items-center gap-1.5 text-[11px] font-semibold text-brand-400">
          <PinIcon className="h-3.5 w-3.5 shrink-0" />
          <span>Pinned Post</span>
        </div>
      )}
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

        <div className="flex shrink-0 items-center gap-2">
          {canModerate && (
            <button
              type="button"
              disabled={pinBusy}
              onClick={() => onTogglePin(post.id, isPinned)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition disabled:opacity-50 ${
                isPinned
                  ? "border-brand-500/40 bg-brand-600/15 text-brand-300 hover:bg-brand-600/25"
                  : "border-white/[0.08] bg-white/[0.03] text-slate-400 hover:border-brand-500/35 hover:text-brand-300"
              }`}
              title={isPinned ? "Unpin post" : "Pin post to top"}
            >
              <PinIcon className="h-3 w-3 shrink-0" />
              <span>{pinBusy ? "…" : isPinned ? "Unpin" : "Pin"}</span>
            </button>
          )}
          {(isAuthor || canModerate) && (
            <button
              type="button"
              onClick={() => onDelete(post)}
              className="text-[11px] font-medium text-slate-500 transition hover:text-rose-400"
            >
              Delete
            </button>
          )}
        </div>
      </div>

      {post.title && (
        <h3 className="mt-3 text-sm font-semibold text-white">{post.title}</h3>
      )}
      {post.content && (
        <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-300">
          {post.content}
        </p>
      )}
      {Array.isArray(post.media_urls) && post.media_urls.length > 0 && (
        <div
          className={`mt-3 ${
            post.media_urls.length > 1
              ? "grid gap-2 sm:grid-cols-2"
              : "w-full sm:max-w-lg"
          }`}
        >
          {post.media_urls.map((url, idx) =>
            isVideoMediaUrl(url) ? (
              <video
                key={`${url}-${idx}`}
                src={url}
                controls
                playsInline
                className={
                  post.media_urls.length === 1
                    ? "block max-h-[460px] w-full rounded-xl border border-white/10 bg-black object-contain sm:max-h-[520px]"
                    : "h-64 w-full rounded-xl border border-white/10 bg-black object-contain sm:h-80"
                }
              />
            ) : (
              <img
                key={`${url}-${idx}`}
                src={url}
                alt={`Post media ${idx + 1}`}
                className={
                  post.media_urls.length === 1
                    ? "block h-auto max-h-[460px] w-full rounded-xl border border-white/10 object-contain sm:w-auto sm:max-h-[520px] sm:max-w-full"
                    : "h-64 w-full rounded-xl border border-white/10 bg-forest-950/40 object-contain sm:h-80"
                }
              />
            )
          )}
        </div>
      )}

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

        <div className="ml-auto">
          <ReportListingButton
            targetType="community_post"
            targetId={post.id}
            targetTitle={post.title || post.content?.slice(0, 80) || "Community Post"}
            label="Report"
            className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[11px] font-medium text-slate-400 transition hover:border-rose-500/30 hover:text-rose-300"
          />
        </div>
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
              {comments.map((c) => {
                const isCommentLiked = likedCommentIds.has(c.id);
                const parentComment = c.parent_comment_id
                  ? comments.find((p) => p.id === c.parent_comment_id)
                  : null;
                return (
                  <li
                    key={c.id}
                    className={`rounded-lg border border-white/[0.06] bg-forest-950/70 p-3 text-xs ${
                      parentComment ? "ml-4 border-l-2 border-l-brand-500/40" : ""
                    }`}
                  >
                    {parentComment && (
                      <p className="mb-1 text-[10px] font-medium text-brand-300">
                        Replying to {parentComment.author_name}
                      </p>
                    )}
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
                    {c.content && (
                      <p className="mt-1 text-slate-300">{c.content}</p>
                    )}
                    {c.image_url && (
                      <img
                        src={c.image_url}
                        alt="Comment attachment"
                        className="mt-2 max-h-56 rounded-lg border border-white/10 object-cover"
                      />
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleCommentLike(c.id)}
                        aria-label={isCommentLiked ? "Unlike comment" : "Like comment"}
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                          isCommentLiked
                            ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                            : "border-white/[0.08] bg-white/[0.03] text-slate-400 hover:border-white/20 hover:text-white"
                        }`}
                      >
                        <HeartIcon
                          className={`h-3 w-3 ${
                            isCommentLiked
                              ? "fill-rose-500 text-rose-500"
                              : "text-slate-400"
                          }`}
                        />
                        <span className="tabular-nums">
                          ({c.likes_count || 0})
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setReplyingTo(c);
                          commentInputRef.current?.focus();
                        }}
                        className="inline-flex items-center rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[11px] font-medium text-slate-400 transition hover:border-white/20 hover:text-white"
                      >
                        Reply
                      </button>

                      <ReportListingButton
                        targetType="community_comment"
                        targetId={c.id}
                        targetTitle={c.content?.slice(0, 80) || "Community Comment"}
                        label="Report"
                        className="ml-auto inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[11px] font-medium text-slate-400 transition hover:border-rose-500/30 hover:text-rose-300"
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <form onSubmit={handleSubmitComment} className="space-y-2">
            {replyingTo && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-brand-500/30 bg-brand-500/10 px-3 py-1.5 text-[11px] text-brand-200">
                <span>
                  Replying to <strong>{replyingTo.author_name}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setReplyingTo(null)}
                  className="font-semibold text-rose-300 hover:underline"
                >
                  Cancel
                </button>
              </div>
            )}
            {commentImagePreview && (
              <div className="flex items-center gap-2">
                <img
                  src={commentImagePreview}
                  alt="Comment picture preview"
                  className="h-16 w-16 rounded-lg border border-white/15 object-cover"
                />
                <button
                  type="button"
                  onClick={clearCommentImage}
                  className="text-[11px] font-medium text-rose-400 hover:underline"
                >
                  Remove photo
                </button>
              </div>
            )}
            <div className="flex items-center gap-2">
              <input
                ref={commentImageInputRef}
                type="file"
                accept="image/*"
                onChange={handleSelectCommentImage}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => commentImageInputRef.current?.click()}
                title="Attach a picture (no videos)"
                className="btn-secondary shrink-0 px-3 py-2 text-xs"
              >
                Photo
              </button>
              <input
                ref={commentInputRef}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={
                  isAuthenticated
                    ? replyingTo
                      ? `Reply to ${replyingTo.author_name}…`
                      : "Write a reply…"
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
            </div>
          </form>
        </div>
      )}
    </article>
  );
}

export function CommunityInteractiveHub({ community }) {
  const { isAuthenticated, user, profile, openAuthPrompt, showToast } =
    useAuthGate();

  const [communityData, setCommunityData] = useState(community);
  const [manageState, setManageState] = useState({
    permissions: null,
    members: [],
    supportsExtendedFields: true,
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [lightboxMedia, setLightboxMedia] = useState(null);

  const [isMember, setIsMember] = useState(false);
  const [extraMembers, setExtraMembers] = useState(0);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    setCommunityData(community);
  }, [community]);

  useEffect(() => {
    let active = true;
    if (!user?.id || !community.slug) {
      setManageState({
        permissions: null,
        members: [],
        supportsExtendedFields: true,
      });
      return () => {
        active = false;
      };
    }
    fetchCommunityManagementState(community.slug).then((state) => {
      if (!active || !state) return;
      setManageState({
        permissions: state.permissions || null,
        members: Array.isArray(state.members) ? state.members : [],
        supportsExtendedFields: state.supportsExtendedFields !== false,
      });
      if (typeof state.memberCount === "number") {
        setExtraMembers(0);
        setCommunityData((prev) => ({ ...prev, member_count: state.memberCount }));
      }
    });
    return () => {
      active = false;
    };
  }, [user?.id, community.slug]);

  const [posts, setPosts] = useState([]);
  const [likedIds, setLikedIds] = useState(new Set());
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [postsError, setPostsError] = useState("");
  const [pinBusyPostId, setPinBusyPostId] = useState(null);
  const [feedTick, setFeedTick] = useState(0);

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [mediaItems, setMediaItems] = useState([]);
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState("");
  const postMediaInputRef = useRef(null);

  const loadData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoadingPosts(true);
      setPostsError("");
    }
    try {
      const [memState, postsResult] = await Promise.all([
        getCommunityMembershipState(user?.id || null, community.slug),
        fetchCommunityPosts(community.slug),
      ]);
      setIsMember(memState.isMember);
      setExtraMembers(memState.extraMembers);
      if (!silent || !postsResult.error) {
        setPosts(postsResult.posts);
        setPostsError(postsResult.error || "");
      }
      if (!silent) {
        setLikedIds(new Set());
        setLoadingPosts(false);
      }

      if (user?.id && postsResult.posts.length > 0) {
        try {
          const liked = await fetchUserLikedPostIds(
            user.id,
            postsResult.posts.map((p) => p.id)
          );
          setLikedIds(liked);
        } catch {
          // The public discussion list remains usable if personal like state fails.
        }
      }
    } catch {
      if (!silent) {
        setPosts([]);
        setPostsError("We couldn't load discussions right now. Please try again.");
        setLikedIds(new Set());
        setLoadingPosts(false);
      }
    }
  }, [user?.id, community.slug]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!community.slug) return undefined;

    const triggerSync = () => {
      loadData({ silent: true });
      setFeedTick((t) => t + 1);
    };

    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      triggerSync();
    }, 4000);

    const handleWake = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        triggerSync();
      }
    };
    window.addEventListener("focus", handleWake);
    document.addEventListener("visibilitychange", handleWake);

    const supabase = getSupabaseBrowserClient();
    let feedChannel = null;
    try {
      if (supabase) {
        feedChannel = supabase
          .channel(`community-feed:${community.slug}`)
          .on("broadcast", { event: "feed_update" }, () => {
            triggerSync();
          })
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "community_posts",
              filter: `community_slug=eq.${community.slug}`,
            },
            () => {
              triggerSync();
            }
          )
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "community_post_likes" },
            () => {
              triggerSync();
            }
          )
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "community_post_comments" },
            () => {
              triggerSync();
            }
          )
          .subscribe();
      }
    } catch {
      feedChannel = null;
    }

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", handleWake);
      document.removeEventListener("visibilitychange", handleWake);
      if (supabase && feedChannel) {
        try {
          supabase.removeChannel(feedChannel);
        } catch {}
      }
    };
  }, [community.slug, loadData]);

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
    const { isMember: next, memberCount, error } = await toggleCommunityMembership(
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
    if (typeof memberCount === "number") {
      setExtraMembers(0);
      setCommunityData((prev) => ({ ...prev, member_count: memberCount }));
    } else {
      setExtraMembers((n) => (next ? n + 1 : Math.max(0, n - 1)));
    }
    showToast(
      next ? `Joined ${communityData.name}!` : `Left ${communityData.name}.`
    );
  };

  const handleSelectPostMedia = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const valid = files.filter(
      (f) => f.type.startsWith("image/") || f.type.startsWith("video/")
    );
    if (valid.length === 0) {
      showToast("Please select photos or videos.");
      e.target.value = "";
      return;
    }
    setMediaItems((prev) => {
      const remaining = Math.max(0, 4 - prev.length);
      const added = valid.slice(0, remaining).map((file) => ({
        file,
        previewUrl: URL.createObjectURL(file),
        kind: file.type.startsWith("video/") ? "video" : "image",
      }));
      return [...prev, ...added];
    });
    e.target.value = "";
  };

  const handleRemovePostMedia = (idx) => {
    setMediaItems((prev) => {
      const target = prev[idx];
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handlePublishPost = async (e) => {
    e.preventDefault();
    setPostError("");

    if (!isAuthenticated) {
      openAuthPrompt({
        title: `Post in ${communityData.name}`,
        message:
          "Sign up or log in to publish discussions and engage with MOUAU & Umudike community members.",
        nextUrl: sanitizeNextUrl(`/communities/${community.slug}`, "/communities"),
      });
      return;
    }

    if (content.trim().length < 4 && mediaItems.length === 0) {
      setPostError("Write a short message or attach a photo/video before posting.");
      return;
    }

    setPosting(true);
    const uploadedUrls = [];
    for (const item of mediaItems) {
      const { url, error: uploadError } = await uploadChatMedia(
        user.id,
        item.file,
        {
          name: item.file.name || (item.kind === "video" ? "post-video.mp4" : "post-image.jpg"),
          fallbackExt: item.kind === "video" ? "mp4" : "jpg",
        }
      );
      if (uploadError) {
        setPosting(false);
        setPostError(uploadError);
        return;
      }
      if (url) uploadedUrls.push(url);
    }

    const { post, error } = await createCommunityPost({
      userId: user.id,
      authorName:
        profile?.full_name || user?.user_metadata?.full_name || "MOUAU Member",
      authorUsername: profile?.username || user?.user_metadata?.username || null,
      authorAvatarUrl: profile?.avatar_url || null,
      communitySlug: community.slug,
      communityName: communityData.name,
      title,
      content,
      mediaUrls: uploadedUrls,
    });
    setPosting(false);

    if (error) {
      setPostError(error);
      return;
    }

    mediaItems.forEach((m) => URL.revokeObjectURL(m.previewUrl));
    setMediaItems([]);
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

    const { liked, error } = await togglePostLike(postId, user.id, community.slug);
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

  const handleTogglePinPost = async (postId, currentlyPinned) => {
    if (!user?.id || !canEditCommunity || pinBusyPostId) return;
    setPinBusyPostId(postId);
    const res = await toggleCommunityPostPin({
      slug: communityData.slug,
      postId,
      pin: !currentlyPinned,
    });
    setPinBusyPostId(null);

    if (!res.ok) {
      showToast(res.error || "Could not update pin status.");
      return;
    }

    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              is_pinned: res.isPinned,
              pinned_at: res.pinnedAt,
            }
          : p
      )
    );
    if (res.community) {
      setCommunityData(res.community);
    } else if (Array.isArray(res.pinnedPostIds)) {
      setCommunityData((prev) => ({
        ...prev,
        pinned_post_ids: res.pinnedPostIds,
      }));
    }
    showToast(
      res.isPinned
        ? "Post pinned to the top of this community."
        : "Post unpinned."
    );
  };

  const handleDeletePost = async (post) => {
    const postId = typeof post === "string" ? post : post?.id;
    const isPostAuthor = Boolean(user?.id && post?.author_id === user.id);
    if (!user?.id || !postId) return;
    if (!isPostAuthor && !canEditCommunity) return;

    if (!isPostAuthor && typeof window !== "undefined") {
      const ok = window.confirm(
        "Remove this member's post from the community? This cannot be undone."
      );
      if (!ok) return;
    }

    let deleteErr = null;
    if (canEditCommunity || !isPostAuthor) {
      const apiRes = await deleteCommunityPostViaApi({
        slug: communityData.slug,
        postId,
      });
      if (apiRes.ok) {
        if (apiRes.community) setCommunityData(apiRes.community);
      } else if (isPostAuthor && apiRes.status === 503) {
        const directRes = await deleteCommunityPost(postId, user.id);
        deleteErr = directRes.error;
      } else {
        deleteErr = apiRes.error;
      }
    } else {
      const directRes = await deleteCommunityPost(postId, user.id);
      deleteErr = directRes.error;
    }

    if (deleteErr) {
      showToast(deleteErr);
      return;
    }
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    setCommunityData((prev) => ({
      ...prev,
      pinned_post_ids: Array.isArray(prev.pinned_post_ids)
        ? prev.pinned_post_ids.filter((id) => id !== postId)
        : [],
    }));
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

  const totalMembers = Math.max(
    0,
    Number(communityData.member_count || 0) + extraMembers
  );
  const canEditCommunity = Boolean(manageState.permissions?.canEdit);

  const orderedPosts = useMemo(() => {
    const fallbackPins = Array.isArray(communityData.pinned_post_ids)
      ? communityData.pinned_post_ids
      : [];
    const fallbackPinIndex = new Map(
      fallbackPins.map((id, idx) => [id, idx])
    );

    return [...posts].sort((a, b) => {
      const aPinned = Boolean(a.is_pinned) || fallbackPinIndex.has(a.id);
      const bPinned = Boolean(b.is_pinned) || fallbackPinIndex.has(b.id);
      if (aPinned !== bPinned) return aPinned ? -1 : 1;

      if (aPinned && bPinned) {
        const aPinTime = a.pinned_at ? new Date(a.pinned_at).getTime() : 0;
        const bPinTime = b.pinned_at ? new Date(b.pinned_at).getTime() : 0;
        if (bPinTime !== aPinTime) return bPinTime - aPinTime;
        const aIdx = fallbackPinIndex.has(a.id) ? fallbackPinIndex.get(a.id) : 999;
        const bIdx = fallbackPinIndex.has(b.id) ? fallbackPinIndex.get(b.id) : 999;
        if (aIdx !== bIdx) return aIdx - bIdx;
      }

      const aCreated = a.created_at ? new Date(a.created_at).getTime() : 0;
      const bCreated = b.created_at ? new Date(b.created_at).getTime() : 0;
      return bCreated - aCreated;
    });
  }, [posts, communityData.pinned_post_ids]);

  return (
    <div className="space-y-6">
      {/* Community Header Card */}
      <section className="surface-panel overflow-hidden p-4 sm:p-6 lg:p-8">
        {communityData.image_url && (
          <div className="-mx-4 -mt-4 mb-4 overflow-hidden border-b border-white/[0.08] bg-forest-950 sm:-mx-6 sm:-mt-6 sm:mb-5 lg:-mx-8 lg:-mt-8">
            <button
              type="button"
              onClick={() =>
                setLightboxMedia({
                  url: communityData.image_url,
                  label: `${communityData.name} Cover Photo`,
                })
              }
              aria-label={`View ${communityData.name} cover photo`}
              className="block w-full cursor-zoom-in text-left"
            >
              <img
                src={communityData.image_url}
                alt={`${communityData.name} cover`}
                className="h-40 w-full object-cover transition hover:opacity-95 sm:h-52"
              />
            </button>
          </div>
        )}

        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0 w-full md:max-w-2xl md:flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="brand">{communityData.category}</Badge>
              <Badge variant="subtle">
                <UsersIcon className="h-3 w-3" />
                {totalMembers.toLocaleString()} {totalMembers === 1 ? "Member" : "Members"}
              </Badge>
              <Badge variant="subtle">{communityData.campus_location}</Badge>
            </div>

            <div className="mt-3.5 flex items-center gap-3.5">
              {communityData.avatar_url && (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxMedia({
                      url: communityData.avatar_url,
                      label: `${communityData.name} Profile Picture`,
                    })
                  }
                  aria-label={`View ${communityData.name} profile picture`}
                  className="shrink-0 cursor-zoom-in rounded-2xl transition hover:opacity-90"
                >
                  <img
                    src={communityData.avatar_url}
                    alt={`${communityData.name} profile picture`}
                    className="h-14 w-14 rounded-2xl border border-white/[0.14] object-cover sm:h-16 sm:w-16"
                  />
                </button>
              )}
              <div className="min-w-0 flex-1">
                <h1 className="break-words text-xl font-bold leading-snug tracking-tight text-white sm:text-3xl">
                  {communityData.name}
                </h1>
                <p className="mt-1 text-xs font-medium text-slate-400">
                  Admin: <span className="text-slate-200">{communityData.admin_name}</span>
                </p>
              </div>
            </div>

            <p className="mt-3 break-words text-sm leading-relaxed text-slate-300">
              {communityData.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 md:shrink-0">
            {canEditCommunity && (
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="btn-secondary px-4 py-2.5 text-xs font-semibold"
              >
                <PenLineIcon className="h-3.5 w-3.5 text-brand-400" />
                <span>Community Settings</span>
              </button>
            )}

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
        </div>

        {communityData.latest_post_preview && (
          <div className="mt-6 rounded-xl border border-brand-500/20 bg-brand-600/[0.06] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              Pinned Topic
            </p>
            <p className="mt-1 text-sm text-slate-200">
              {communityData.latest_post_preview}
            </p>
          </div>
        )}

        {communityData.rules && communityData.rules.trim() && (
          <div className="mt-4 rounded-xl border border-white/[0.08] bg-forest-950/50 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              Community Rules
            </p>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-300">
              {communityData.rules
                .split(/\r?\n/)
                .map((line) => line.trim())
                .filter(Boolean)
                .map((rule, idx) => (
                  <li key={`${idx}-${rule.slice(0, 20)}`} className="whitespace-pre-wrap">
                    {rule}
                  </li>
                ))}
            </ul>
          </div>
        )}
      </section>

      <CommunitySettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        community={communityData}
        permissions={manageState.permissions}
        initialMembers={manageState.members}
        supportsExtendedFields={manageState.supportsExtendedFields}
        onUpdated={(updated) => setCommunityData((prev) => ({ ...prev, ...updated }))}
        onMembersRefresh={(nextState) => {
          if (!nextState) return;
          setManageState({
            permissions: nextState.permissions || manageState.permissions,
            members: Array.isArray(nextState.members) ? nextState.members : [],
            supportsExtendedFields: nextState.supportsExtendedFields !== false,
          });
        }}
      />

      {lightboxMedia && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setLightboxMedia(null)}
          role="dialog"
          aria-modal="true"
          aria-label={lightboxMedia.label}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90dvh] max-w-3xl overflow-hidden rounded-2xl border border-white/15 bg-black shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setLightboxMedia(null)}
              aria-label="Close image preview"
              className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-sm font-bold text-white transition hover:bg-black"
            >
              ✕
            </button>
            <img
              src={lightboxMedia.url}
              alt={lightboxMedia.label}
              className="max-h-[85dvh] w-auto max-w-full object-contain"
            />
          </div>
        </div>
      )}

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
          placeholder={`Share an update, question, photo, or video with ${communityData.name}…`}
          maxLength={1200}
          className={INPUT_CLASS}
        />

        {mediaItems.length > 0 && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {mediaItems.map((item, idx) => (
              <div
                key={`${item.previewUrl}-${idx}`}
                className="relative overflow-hidden rounded-xl border border-white/10 bg-forest-950"
              >
                {item.kind === "video" ? (
                  <video
                    src={item.previewUrl}
                    controls
                    className="h-24 w-full object-cover"
                  />
                ) : (
                  <img
                    src={item.previewUrl}
                    alt={`Selected media ${idx + 1}`}
                    className="h-24 w-full object-cover"
                  />
                )}
                <button
                  type="button"
                  onClick={() => handleRemovePostMedia(idx)}
                  className="absolute right-1 top-1 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-rose-600"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

        {postError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
          >
            <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{postError}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <input
              ref={postMediaInputRef}
              type="file"
              accept="image/*,video/*"
              multiple
              onChange={handleSelectPostMedia}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => postMediaInputRef.current?.click()}
              className="btn-secondary px-3 py-1.5 text-xs"
            >
              + Photo / Video
            </button>
            <p className="text-[11px] text-slate-500">
              {isAuthenticated
                ? "Up to 4 photos or videos."
                : "Sign in to publish."}
            </p>
          </div>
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
        ) : postsError ? (
          <div className="surface-panel p-6 text-center" role="alert">
            <p className="text-sm text-slate-300">{postsError}</p>
            <button type="button" onClick={loadData} className="btn-secondary mt-3 px-4 py-2 text-xs">
              Try again
            </button>
          </div>
        ) : posts.length === 0 ? (
          <div className="surface-panel p-8 text-center">
            <p className="text-sm font-semibold text-white">
              No discussions posted yet
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Be the first member to start a conversation in {communityData.name}.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {orderedPosts.map((post) => {
              const fallbackPins = Array.isArray(communityData.pinned_post_ids)
                ? communityData.pinned_post_ids
                : [];
              const isPinned =
                Boolean(post.is_pinned) || fallbackPins.includes(post.id);
              return (
                <PostItem
                  key={post.id}
                  post={post}
                  isLiked={likedIds.has(post.id)}
                  isAuthor={Boolean(user?.id && post.author_id === user.id)}
                  isPinned={isPinned}
                  canModerate={canEditCommunity}
                  pinBusy={pinBusyPostId === post.id}
                  feedTick={feedTick}
                  onToggleLike={handleToggleLike}
                  onTogglePin={handleTogglePinPost}
                  onDelete={handleDeletePost}
                  onCommentAdded={handleCommentAdded}
                />
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
