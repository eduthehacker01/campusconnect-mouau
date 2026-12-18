import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/server/adminAuth";
import { getServiceClient } from "@/lib/server/datingPayments";

export const dynamic = "force-dynamic";

function isMissingTableError(error) {
  if (!error) return false;
  const code = String(error.code || "");
  const msg = String(error.message || "");
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    /does not exist|schema cache|Could not find the table/i.test(msg)
  );
}

async function resolveOptionalUser(request, supabase) {
  try {
    const authHeader = request.headers.get("authorization") || "";
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";
    if (!token) return null;
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user?.id) return null;
    return data.user;
  } catch {
    return null;
  }
}

async function safeInsertNotification(supabase, { recipientId, type, title, body, href }) {
  if (!recipientId || !title) return;
  try {
    await supabase.from("notifications").insert({
      user_id: recipientId,
      type,
      title,
      body: body || "Tap to view the article.",
      href: href || "/bloggers",
    });
  } catch {
    // Non-blocking notification insert.
  }
}

export async function GET(request) {
  const supabase = getServiceClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Blog engagement service is not configured." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(request.url);
  const articleId = String(searchParams.get("articleId") || "").trim();
  if (!articleId) {
    return NextResponse.json({ error: "Missing articleId." }, { status: 400 });
  }

  const caller = await resolveOptionalUser(request, supabase);

  const [likesRes, commentsRes] = await Promise.all([
    supabase
      .from("blog_article_likes")
      .select("user_id")
      .eq("article_id", articleId),
    supabase
      .from("blog_article_comments")
      .select("*")
      .eq("article_id", articleId)
      .order("created_at", { ascending: true }),
  ]);

  if (isMissingTableError(likesRes.error) || isMissingTableError(commentsRes.error)) {
    return NextResponse.json({
      likesCount: 0,
      articleLikedByMe: false,
      comments: [],
      likedCommentIds: [],
      needsMigration: true,
    });
  }

  if (likesRes.error || commentsRes.error) {
    return NextResponse.json(
      {
        error:
          likesRes.error?.message ||
          commentsRes.error?.message ||
          "Could not load article engagement.",
      },
      { status: 500 }
    );
  }

  const likeRows = Array.isArray(likesRes.data) ? likesRes.data : [];
  const rawComments = Array.isArray(commentsRes.data) ? commentsRes.data : [];
  const articleLikedByMe = Boolean(
    caller?.id && likeRows.some((r) => r.user_id === caller.id)
  );

  const commentIds = rawComments.map((c) => c.id).filter(Boolean);
  const likedCommentIds = [];
  const commentLikeCounts = new Map();

  if (commentIds.length > 0) {
    const { data: cLikeRows, error: cLikeErr } = await supabase
      .from("blog_article_comment_likes")
      .select("comment_id, user_id")
      .in("comment_id", commentIds);

    if (!cLikeErr && Array.isArray(cLikeRows)) {
      for (const row of cLikeRows) {
        commentLikeCounts.set(
          row.comment_id,
          (commentLikeCounts.get(row.comment_id) || 0) + 1
        );
        if (caller?.id && row.user_id === caller.id) {
          likedCommentIds.push(row.comment_id);
        }
      }
    }
  }

  const comments = rawComments.map((c) => ({
    ...c,
    likes_count: commentLikeCounts.has(c.id)
      ? commentLikeCounts.get(c.id)
      : c.likes_count || 0,
  }));

  return NextResponse.json({
    likesCount: likeRows.length,
    articleLikedByMe,
    comments,
    likedCommentIds,
    needsMigration: false,
  });
}

export async function POST(request) {
  const supabase = getServiceClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Blog engagement service is not configured." },
      { status: 503 }
    );
  }

  const { user: caller, errorResponse } = await requireAuthenticatedUser(request);
  if (errorResponse) return errorResponse;

  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const action = String(body.action || "").trim();
  const articleId = String(body.articleId || "").trim();

  const { data: callerProfile } = await supabase
    .from("profiles")
    .select("full_name, username")
    .eq("id", caller.id)
    .maybeSingle();

  const actorName =
    callerProfile?.full_name?.trim() ||
    caller.user_metadata?.full_name?.trim() ||
    (callerProfile?.username ? `@${callerProfile.username}` : "MOUAU Member");
  const actorUsername =
    callerProfile?.username?.trim() || caller.user_metadata?.username?.trim() || null;

  if (action === "toggle_article_like") {
    if (!articleId) {
      return NextResponse.json({ error: "Missing articleId." }, { status: 400 });
    }

    const { data: article } = await supabase
      .from("blog_articles")
      .select("id, slug, author_id, title")
      .eq("id", articleId)
      .maybeSingle();
    if (!article) {
      return NextResponse.json({ error: "Article not found." }, { status: 404 });
    }

    const { data: existing, error: fetchErr } = await supabase
      .from("blog_article_likes")
      .select("id")
      .eq("article_id", articleId)
      .eq("user_id", caller.id)
      .maybeSingle();

    if (isMissingTableError(fetchErr)) {
      return NextResponse.json(
        { error: "Blog likes table needs migration 058 in Supabase." },
        { status: 503 }
      );
    }
    if (fetchErr) {
      return NextResponse.json({ error: fetchErr.message }, { status: 500 });
    }

    let liked = false;
    if (existing) {
      const { error: delErr } = await supabase
        .from("blog_article_likes")
        .delete()
        .eq("id", existing.id);
      if (delErr) {
        return NextResponse.json({ error: delErr.message }, { status: 500 });
      }
      liked = false;
    } else {
      const { error: insErr } = await supabase
        .from("blog_article_likes")
        .insert({ article_id: articleId, user_id: caller.id });
      if (insErr) {
        return NextResponse.json({ error: insErr.message }, { status: 500 });
      }
      liked = true;

      if (article.author_id && article.author_id !== caller.id) {
        await safeInsertNotification(supabase, {
          recipientId: article.author_id,
          type: "blog_like",
          title: `${actorName} liked your blog post`,
          body: article.title,
          href: `/bloggers/articles/${article.slug}`,
        });
      }
    }

    const { count } = await supabase
      .from("blog_article_likes")
      .select("id", { count: "exact", head: true })
      .eq("article_id", articleId);

    return NextResponse.json({
      liked,
      likesCount: typeof count === "number" ? count : 0,
    });
  }

  if (action === "add_comment") {
    const content = String(body.content || "").trim();
    const parentCommentId = body.parentCommentId ? String(body.parentCommentId).trim() : null;
    if (!articleId || content.length < 1) {
      return NextResponse.json(
        { error: "Write a comment before posting." },
        { status: 400 }
      );
    }
    if (content.length > 1500) {
      return NextResponse.json(
        { error: "Comment must be 1,500 characters or less." },
        { status: 400 }
      );
    }

    const { data: article } = await supabase
      .from("blog_articles")
      .select("id, slug, author_id, title")
      .eq("id", articleId)
      .maybeSingle();
    if (!article) {
      return NextResponse.json({ error: "Article not found." }, { status: 404 });
    }

    let parentComment = null;
    if (parentCommentId) {
      const { data: pRow } = await supabase
        .from("blog_article_comments")
        .select("id, author_id, author_name, article_id")
        .eq("id", parentCommentId)
        .eq("article_id", articleId)
        .maybeSingle();
      if (!pRow) {
        return NextResponse.json(
          { error: "Parent comment not found." },
          { status: 404 }
        );
      }
      parentComment = pRow;
    }

    const { data: created, error: insErr } = await supabase
      .from("blog_article_comments")
      .insert({
        article_id: articleId,
        author_id: caller.id,
        author_name: actorName,
        author_username: actorUsername,
        parent_comment_id: parentComment ? parentComment.id : null,
        content,
      })
      .select("*")
      .single();

    if (isMissingTableError(insErr)) {
      return NextResponse.json(
        { error: "Blog comments table needs migration 058 in Supabase." },
        { status: 503 }
      );
    }
    if (insErr || !created) {
      return NextResponse.json(
        { error: insErr?.message || "Could not post comment." },
        { status: 500 }
      );
    }

    const notifiedIds = new Set([caller.id]);
    if (parentComment?.author_id && !notifiedIds.has(parentComment.author_id)) {
      notifiedIds.add(parentComment.author_id);
      await safeInsertNotification(supabase, {
        recipientId: parentComment.author_id,
        type: "blog_reply",
        title: `${actorName} replied to your comment`,
        body: content.slice(0, 120),
        href: `/bloggers/articles/${article.slug}`,
      });
    }
    if (article.author_id && !notifiedIds.has(article.author_id)) {
      await safeInsertNotification(supabase, {
        recipientId: article.author_id,
        type: "blog_comment",
        title: `${actorName} commented on your blog post`,
        body: content.slice(0, 120),
        href: `/bloggers/articles/${article.slug}`,
      });
    }

    return NextResponse.json({
      comment: { ...created, likes_count: 0 },
    });
  }

  if (action === "toggle_comment_like") {
    const commentId = String(body.commentId || "").trim();
    if (!commentId) {
      return NextResponse.json({ error: "Missing commentId." }, { status: 400 });
    }

    const { data: comment, error: cErr } = await supabase
      .from("blog_article_comments")
      .select("id, article_id, author_id, content")
      .eq("id", commentId)
      .maybeSingle();

    if (isMissingTableError(cErr)) {
      return NextResponse.json(
        { error: "Blog comment likes table needs migration 058 in Supabase." },
        { status: 503 }
      );
    }
    if (cErr || !comment) {
      return NextResponse.json({ error: "Comment not found." }, { status: 404 });
    }

    const { data: existing, error: fetchErr } = await supabase
      .from("blog_article_comment_likes")
      .select("id")
      .eq("comment_id", commentId)
      .eq("user_id", caller.id)
      .maybeSingle();

    if (fetchErr) {
      return NextResponse.json({ error: fetchErr.message }, { status: 500 });
    }

    let liked = false;
    if (existing) {
      const { error: delErr } = await supabase
        .from("blog_article_comment_likes")
        .delete()
        .eq("id", existing.id);
      if (delErr) {
        return NextResponse.json({ error: delErr.message }, { status: 500 });
      }
      liked = false;
    } else {
      const { error: insErr } = await supabase
        .from("blog_article_comment_likes")
        .insert({ comment_id: commentId, user_id: caller.id });
      if (insErr) {
        return NextResponse.json({ error: insErr.message }, { status: 500 });
      }
      liked = true;

      if (comment.author_id && comment.author_id !== caller.id) {
        const { data: article } = await supabase
          .from("blog_articles")
          .select("slug")
          .eq("id", comment.article_id)
          .maybeSingle();
        await safeInsertNotification(supabase, {
          recipientId: comment.author_id,
          type: "blog_comment_like",
          title: `${actorName} liked your comment`,
          body: comment.content.slice(0, 120),
          href: article?.slug ? `/bloggers/articles/${article.slug}` : "/bloggers",
        });
      }
    }

    const { count } = await supabase
      .from("blog_article_comment_likes")
      .select("id", { count: "exact", head: true })
      .eq("comment_id", commentId);

    return NextResponse.json({
      liked,
      likesCount: typeof count === "number" ? count : 0,
    });
  }

  if (action === "delete_comment") {
    const commentId = String(body.commentId || "").trim();
    if (!commentId) {
      return NextResponse.json({ error: "Missing commentId." }, { status: 400 });
    }

    const { data: comment } = await supabase
      .from("blog_article_comments")
      .select("id, article_id, author_id")
      .eq("id", commentId)
      .maybeSingle();
    if (!comment) {
      return NextResponse.json({ error: "Comment not found." }, { status: 404 });
    }

    const { data: article } = await supabase
      .from("blog_articles")
      .select("author_id")
      .eq("id", comment.article_id)
      .maybeSingle();

    if (comment.author_id !== caller.id && article?.author_id !== caller.id) {
      return NextResponse.json(
        { error: "You can only delete your own comment." },
        { status: 403 }
      );
    }

    const { error: delErr } = await supabase
      .from("blog_article_comments")
      .delete()
      .eq("id", commentId);
    if (delErr) {
      return NextResponse.json({ error: delErr.message }, { status: 500 });
    }

    return NextResponse.json({ deleted: true });
  }

  return NextResponse.json({ error: "Invalid action." }, { status: 400 });
}
