import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import crypto from "node:crypto";
import { requireAuthenticatedUser } from "@/lib/server/adminAuth";
import { getServiceClient } from "@/lib/server/datingPayments";
import { broadcastServerNotifications } from "@/lib/server/realtimeBroadcast";

export const dynamic = "force-dynamic";

const ENGAGEMENT_BUCKET = "blog-engagement";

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
    await broadcastServerNotifications([recipientId], { type, title });
  } catch {
    // Non-blocking notification insert.
  }
}

async function ensureEngagementBucket(supabase) {
  const { data: buckets } = await supabase.storage.listBuckets();
  const exists = Array.isArray(buckets) && buckets.some((b) => b.name === ENGAGEMENT_BUCKET);
  if (!exists) {
    await supabase.storage.createBucket(ENGAGEMENT_BUCKET, {
      public: false,
    });
  }
}

function sanitizeArticleKey(articleId) {
  return String(articleId || "").replace(/[^a-zA-Z0-9_-]/g, "");
}

async function readStoreDoc(supabase, articleId) {
  const safeId = sanitizeArticleKey(articleId);
  if (!safeId) return { articleLikeUserIds: [], comments: [] };
  const path = `articles/${safeId}.json`;
  const { data, error } = await supabase.storage.from(ENGAGEMENT_BUCKET).download(path);
  if (error || !data) {
    return { articleLikeUserIds: [], comments: [] };
  }
  try {
    const text = await data.text();
    const parsed = JSON.parse(text);
    return {
      articleLikeUserIds: Array.isArray(parsed?.articleLikeUserIds)
        ? parsed.articleLikeUserIds
        : [],
      comments: Array.isArray(parsed?.comments) ? parsed.comments : [],
    };
  } catch {
    return { articleLikeUserIds: [], comments: [] };
  }
}

async function writeStoreDoc(supabase, articleId, doc) {
  const safeId = sanitizeArticleKey(articleId);
  if (!safeId) return { error: "Invalid articleId." };
  await ensureEngagementBucket(supabase);
  const path = `articles/${safeId}.json`;
  const blob = Buffer.from(JSON.stringify(doc), "utf-8");
  const { error } = await supabase.storage.from(ENGAGEMENT_BUCKET).upload(path, blob, {
    contentType: "application/json",
    upsert: true,
    cacheControl: "0",
  });
  return { error: error?.message || null };
}

async function findCommentArticleViaStore(supabase, commentId) {
  await ensureEngagementBucket(supabase);
  const { data: files } = await supabase.storage
    .from(ENGAGEMENT_BUCKET)
    .list("articles", { limit: 1000 });
  if (!Array.isArray(files)) return null;
  for (const f of files) {
    if (!f.name?.endsWith(".json")) continue;
    const articleId = f.name.slice(0, -5);
    const doc = await readStoreDoc(supabase, articleId);
    const idx = doc.comments.findIndex((c) => c.id === commentId);
    if (idx !== -1) {
      return { articleId, doc, idx };
    }
  }
  return null;
}

function buildClientPayloadFromStore(doc, callerId = null) {
  const likeSet = new Set(doc.articleLikeUserIds || []);
  const likedCommentIds = [];
  const comments = (doc.comments || []).map((c) => {
    const cLikes = Array.isArray(c.likedUserIds) ? c.likedUserIds : [];
    if (callerId && cLikes.includes(callerId)) {
      likedCommentIds.push(c.id);
    }
    const { likedUserIds: _omit, ...publicComment } = c;
    return {
      ...publicComment,
      likes_count: cLikes.length,
    };
  });

  return {
    likesCount: likeSet.size,
    articleLikedByMe: Boolean(callerId && likeSet.has(callerId)),
    comments,
    likedCommentIds,
  };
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
    const doc = await readStoreDoc(supabase, articleId);
    return NextResponse.json(buildClientPayloadFromStore(doc, caller?.id || null));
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

  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const action = String(body.action || "").trim();
  const articleId = String(body.articleId || "").trim();

  if (action === "track_read") {
    if (!articleId) {
      return NextResponse.json({ error: "Missing articleId." }, { status: 400 });
    }
    const { data: article } = await supabase
      .from("blog_articles")
      .select("id, slug, read_count")
      .eq("id", articleId)
      .maybeSingle();
    if (!article) {
      return NextResponse.json({ error: "Article not found." }, { status: 404 });
    }
    const nextReadCount = Number(article.read_count || 0) + 1;
    const { error: updErr } = await supabase
      .from("blog_articles")
      .update({ read_count: nextReadCount })
      .eq("id", articleId);
    if (!updErr) {
      try {
        revalidatePath("/bloggers");
        if (article.slug) revalidatePath(`/bloggers/articles/${article.slug}`);
      } catch {}
    }
    return NextResponse.json({
      readCount: updErr ? Number(article.read_count || 0) : nextReadCount,
    });
  }

  const { user: caller, errorResponse } = await requireAuthenticatedUser(request);
  if (errorResponse) return errorResponse;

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
      const doc = await readStoreDoc(supabase, articleId);
      const set = new Set(doc.articleLikeUserIds || []);
      let liked = false;
      if (set.has(caller.id)) {
        set.delete(caller.id);
        liked = false;
      } else {
        set.add(caller.id);
        liked = true;
      }
      doc.articleLikeUserIds = Array.from(set);
      const { error: saveErr } = await writeStoreDoc(supabase, articleId, doc);
      if (saveErr) {
        return NextResponse.json({ error: saveErr }, { status: 500 });
      }
      if (liked && article.author_id && article.author_id !== caller.id) {
        await safeInsertNotification(supabase, {
          recipientId: article.author_id,
          type: "blog_like",
          title: `${actorName} liked your blog post`,
          body: article.title,
          href: `/bloggers/articles/${article.slug}`,
        });
      }
      return NextResponse.json({
        liked,
        likesCount: doc.articleLikeUserIds.length,
      });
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
      const { data: pRow, error: pErr } = await supabase
        .from("blog_article_comments")
        .select("id, author_id, author_name, article_id")
        .eq("id", parentCommentId)
        .eq("article_id", articleId)
        .maybeSingle();

      if (isMissingTableError(pErr)) {
        const doc = await readStoreDoc(supabase, articleId);
        const foundParent = doc.comments.find((c) => c.id === parentCommentId);
        if (!foundParent) {
          return NextResponse.json(
            { error: "Parent comment not found." },
            { status: 404 }
          );
        }
        parentComment = foundParent;
      } else {
        if (!pRow) {
          return NextResponse.json(
            { error: "Parent comment not found." },
            { status: 404 }
          );
        }
        parentComment = pRow;
      }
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
      const doc = await readStoreDoc(supabase, articleId);
      const newComment = {
        id: crypto.randomUUID(),
        article_id: articleId,
        author_id: caller.id,
        author_name: actorName,
        author_username: actorUsername,
        parent_comment_id: parentComment ? parentComment.id : null,
        content,
        likedUserIds: [],
        created_at: new Date().toISOString(),
      };
      doc.comments.push(newComment);
      const { error: saveErr } = await writeStoreDoc(supabase, articleId, doc);
      if (saveErr) {
        return NextResponse.json({ error: saveErr }, { status: 500 });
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

      const { likedUserIds: _omit, ...publicComment } = newComment;
      return NextResponse.json({
        comment: { ...publicComment, likes_count: 0 },
      });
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
      const targetArticleId = articleId;
      let storeFound = null;
      if (targetArticleId) {
        const doc = await readStoreDoc(supabase, targetArticleId);
        const idx = doc.comments.findIndex((c) => c.id === commentId);
        if (idx !== -1) storeFound = { articleId: targetArticleId, doc, idx };
      }
      if (!storeFound) {
        storeFound = await findCommentArticleViaStore(supabase, commentId);
      }
      if (!storeFound) {
        return NextResponse.json({ error: "Comment not found." }, { status: 404 });
      }

      const targetComment = storeFound.doc.comments[storeFound.idx];
      const set = new Set(
        Array.isArray(targetComment.likedUserIds) ? targetComment.likedUserIds : []
      );
      let liked = false;
      if (set.has(caller.id)) {
        set.delete(caller.id);
        liked = false;
      } else {
        set.add(caller.id);
        liked = true;
      }
      targetComment.likedUserIds = Array.from(set);
      const { error: saveErr } = await writeStoreDoc(
        supabase,
        storeFound.articleId,
        storeFound.doc
      );
      if (saveErr) {
        return NextResponse.json({ error: saveErr }, { status: 500 });
      }

      if (liked && targetComment.author_id && targetComment.author_id !== caller.id) {
        const { data: article } = await supabase
          .from("blog_articles")
          .select("slug")
          .eq("id", storeFound.articleId)
          .maybeSingle();
        await safeInsertNotification(supabase, {
          recipientId: targetComment.author_id,
          type: "blog_comment_like",
          title: `${actorName} liked your comment`,
          body: String(targetComment.content || "").slice(0, 120),
          href: article?.slug ? `/bloggers/articles/${article.slug}` : "/bloggers",
        });
      }

      return NextResponse.json({
        liked,
        likesCount: targetComment.likedUserIds.length,
      });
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

    const { data: comment, error: cErr } = await supabase
      .from("blog_article_comments")
      .select("id, article_id, author_id")
      .eq("id", commentId)
      .maybeSingle();

    if (isMissingTableError(cErr)) {
      let storeFound = null;
      if (articleId) {
        const doc = await readStoreDoc(supabase, articleId);
        const idx = doc.comments.findIndex((c) => c.id === commentId);
        if (idx !== -1) storeFound = { articleId, doc, idx };
      }
      if (!storeFound) {
        storeFound = await findCommentArticleViaStore(supabase, commentId);
      }
      if (!storeFound) {
        return NextResponse.json({ error: "Comment not found." }, { status: 404 });
      }
      const targetComment = storeFound.doc.comments[storeFound.idx];
      const { data: article } = await supabase
        .from("blog_articles")
        .select("author_id")
        .eq("id", storeFound.articleId)
        .maybeSingle();
      if (targetComment.author_id !== caller.id && article?.author_id !== caller.id) {
        return NextResponse.json(
          { error: "You can only delete your own comment." },
          { status: 403 }
        );
      }
      const toRemove = new Set([commentId]);
      let changed = true;
      while (changed) {
        changed = false;
        for (const c of storeFound.doc.comments) {
          if (c.parent_comment_id && toRemove.has(c.parent_comment_id) && !toRemove.has(c.id)) {
            toRemove.add(c.id);
            changed = true;
          }
        }
      }
      storeFound.doc.comments = storeFound.doc.comments.filter((c) => !toRemove.has(c.id));
      const { error: saveErr } = await writeStoreDoc(
        supabase,
        storeFound.articleId,
        storeFound.doc
      );
      if (saveErr) {
        return NextResponse.json({ error: saveErr }, { status: 500 });
      }
      return NextResponse.json({ deleted: true });
    }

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
