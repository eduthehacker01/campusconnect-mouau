import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/server/datingPayments";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { broadcastServerNotifications } from "@/lib/server/realtimeBroadcast";

async function fetchFollowersForUsername(admin, authorUsername) {
  const cleanUsername = String(authorUsername || "").trim().toLowerCase();
  if (!cleanUsername) return [];

  const clients = [admin, getSupabaseServerClient()].filter(Boolean);
  for (const client of clients) {
    try {
      const { data, error } = await client
        .from("user_follows")
        .select("follower_id")
        .ilike("target_username", cleanUsername)
        .limit(1000);
      if (!error && Array.isArray(data)) {
        return Array.from(
          new Set(data.map((r) => String(r?.follower_id || "").trim()).filter(Boolean))
        );
      }
    } catch {
      // Try public fallback client if service_role lacks grant on user_follows
    }
  }
  return [];
}

export async function POST(req) {
  try {
    const body = await req.json();
    const {
      kind,
      actorUserId,
      postId,
      commentId,
      parentCommentId,
      communitySlug,
      communityName,
      postTitle,
      postContent,
      articleId,
      articleSlug,
      articleTitle,
    } = body || {};

    if (!actorUserId || !kind) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    const admin = getServiceClient();
    if (!admin) return NextResponse.json({ ok: false, skipped: true });

    const { data: actor } = await admin
      .from("profiles")
      .select("full_name, username")
      .eq("id", actorUserId)
      .maybeSingle();

    const actorName =
      actor?.full_name?.trim() ||
      (actor?.username ? `@${actor.username}` : "Someone");

    // 1. Follower broadcast notifications when an author creates a community post or blog article
    if (kind === "new_post" || kind === "new_blog_article") {
      const followerIds = await fetchFollowersForUsername(admin, actor?.username);
      const targets = followerIds.filter((fid) => fid !== String(actorUserId));
      if (targets.length === 0) {
        return NextResponse.json({ ok: true, recipientIds: [] });
      }

      const isBlog = kind === "new_blog_article";
      const snippet = String(postTitle || postContent || articleTitle || "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 110);

      const title = isBlog
        ? `${actorName} published a new article`
        : `${actorName} posted in ${communityName || "a community"}`;
      const notifBody = snippet || (isBlog ? "Tap to read now." : "Tap to view the new post.");
      const href = isBlog
        ? articleSlug
          ? `/bloggers/articles/${articleSlug}`
          : "/bloggers"
        : `/communities/${communitySlug || ""}`;

      const rows = targets.map((uid) => ({
        user_id: uid,
        type: kind,
        title,
        body: notifBody,
        href,
      }));

      await admin.from("notifications").insert(rows);
      await broadcastServerNotifications(targets, { type: kind, title });

      return NextResponse.json({ ok: true, recipientIds: targets });
    }

    // 2. Direct engagement notifications (likes, comments, replies)
    const recipients = new Map();
    let resolvedSlug = communitySlug || "";

    if (kind === "post_like" && postId) {
      const { data: post } = await admin
        .from("community_posts")
        .select("author_id, community_slug")
        .eq("id", postId)
        .maybeSingle();
      if (post?.author_id && post.author_id !== actorUserId) {
        resolvedSlug = resolvedSlug || post.community_slug || "";
        recipients.set(post.author_id, {
          type: "post_like",
          title: `${actorName} liked your community post`,
          body: "Tap to view the discussion.",
          href: `/communities/${resolvedSlug}`,
        });
      }
    } else if (kind === "post_comment" && postId) {
      const [{ data: post }, parentRes] = await Promise.all([
        admin
          .from("community_posts")
          .select("author_id, community_slug")
          .eq("id", postId)
          .maybeSingle(),
        parentCommentId
          ? admin
              .from("community_post_comments")
              .select("author_id")
              .eq("id", parentCommentId)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

      resolvedSlug = resolvedSlug || post?.community_slug || "";
      const commentSnippet = String(postContent || "").trim().slice(0, 110);

      if (
        parentRes?.data?.author_id &&
        parentRes.data.author_id !== actorUserId
      ) {
        recipients.set(parentRes.data.author_id, {
          type: "post_comment",
          title: `${actorName} replied to your comment`,
          body: commentSnippet || "Tap to view the reply.",
          href: `/communities/${resolvedSlug}`,
        });
      }

      if (
        post?.author_id &&
        post.author_id !== actorUserId &&
        !recipients.has(post.author_id)
      ) {
        recipients.set(post.author_id, {
          type: "post_comment",
          title: `${actorName} commented on your post`,
          body: commentSnippet || "Tap to view the discussion.",
          href: `/communities/${resolvedSlug}`,
        });
      }
    } else if (kind === "comment_like" && commentId) {
      const { data: c } = await admin
        .from("community_post_comments")
        .select("author_id, post_id")
        .eq("id", commentId)
        .maybeSingle();
      if (!resolvedSlug && c?.post_id) {
        const { data: post } = await admin
          .from("community_posts")
          .select("community_slug")
          .eq("id", c.post_id)
          .maybeSingle();
        resolvedSlug = post?.community_slug || "";
      }
      if (c?.author_id && c.author_id !== actorUserId) {
        recipients.set(c.author_id, {
          type: "comment_like",
          title: `${actorName} liked your comment`,
          body: "Tap to view the reply.",
          href: `/communities/${resolvedSlug}`,
        });
      }
    }

    if (recipients.size === 0) {
      return NextResponse.json({ ok: true, skipped: true, recipientIds: [] });
    }

    const tenSecondsAgo = new Date(Date.now() - 10000).toISOString();
    const recipientIds = [];

    for (const [uid, notif] of recipients.entries()) {
      recipientIds.push(uid);
      const { data: recentDup } = await admin
        .from("notifications")
        .select("id")
        .eq("user_id", uid)
        .eq("type", notif.type)
        .eq("title", notif.title)
        .gte("created_at", tenSecondsAgo)
        .limit(1)
        .maybeSingle();

      if (!recentDup) {
        await admin.from("notifications").insert({
          user_id: uid,
          type: notif.type,
          title: notif.title,
          body: notif.body,
          href: notif.href,
        });
      }
    }

    await broadcastServerNotifications(recipientIds, { type: kind });

    return NextResponse.json({ ok: true, recipientIds });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
