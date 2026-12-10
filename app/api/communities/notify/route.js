import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function POST(req) {
  try {
    const body = await req.json();
    const { kind, actorUserId, postId, commentId, communitySlug } = body || {};
    if (!actorUserId || !kind) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    const admin = getAdminClient();
    if (!admin) return NextResponse.json({ ok: false, skipped: true });

    let recipientId = null;
    let resolvedSlug = communitySlug || "";
    let title = "";
    let notifBody = "Tap to view the discussion.";

    const { data: actor } = await admin
      .from("profiles")
      .select("full_name, username")
      .eq("id", actorUserId)
      .maybeSingle();

    const actorName =
      actor?.full_name?.trim() ||
      (actor?.username ? `@${actor.username}` : "Someone");

    if (kind === "post_like" && postId) {
      const { data: post } = await admin
        .from("community_posts")
        .select("author_id, community_slug")
        .eq("id", postId)
        .maybeSingle();
      recipientId = post?.author_id;
      resolvedSlug = resolvedSlug || post?.community_slug || "";
      title = `${actorName} liked your community post`;
    } else if (kind === "post_comment" && postId) {
      const { data: post } = await admin
        .from("community_posts")
        .select("author_id, community_slug")
        .eq("id", postId)
        .maybeSingle();
      recipientId = post?.author_id;
      resolvedSlug = resolvedSlug || post?.community_slug || "";
      title = `${actorName} commented on your post`;
    } else if (kind === "comment_like" && commentId) {
      const { data: c } = await admin
        .from("community_post_comments")
        .select("author_id, post_id")
        .eq("id", commentId)
        .maybeSingle();
      recipientId = c?.author_id;
      if (!resolvedSlug && c?.post_id) {
        const { data: post } = await admin
          .from("community_posts")
          .select("community_slug")
          .eq("id", c.post_id)
          .maybeSingle();
        resolvedSlug = post?.community_slug || "";
      }
      title = `${actorName} liked your comment`;
    }

    if (!recipientId || recipientId === actorUserId || !title) {
      return NextResponse.json({ ok: true, skipped: true });
    }

    const tenSecondsAgo = new Date(Date.now() - 10000).toISOString();
    const { data: recentDup } = await admin
      .from("notifications")
      .select("id")
      .eq("user_id", recipientId)
      .eq("type", kind)
      .eq("title", title)
      .gte("created_at", tenSecondsAgo)
      .limit(1)
      .maybeSingle();

    if (recentDup) {
      return NextResponse.json({ ok: true, deduplicated: true });
    }

    await admin.from("notifications").insert({
      user_id: recipientId,
      type: kind,
      title,
      body: notifBody,
      href: `/communities/${resolvedSlug}`,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
