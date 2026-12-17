import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const EDIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const DELETED_PLACEHOLDER = "🚫 This message was deleted";

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Authenticated server endpoint for sender message mutations:
 * - action: "edit" (enforces 10-minute window)
 * - action: "delete_everyone"
 * Uses service_role after strictly verifying JWT & sender_id === caller.id so
 * edit and delete-for-everyone work reliably even before migration 019 RLS is applied.
 */
export async function POST(request) {
  const supabase = getServiceClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Server message service is not configured." },
      { status: 503 }
    );
  }

  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: authData, error: authErr } = await supabase.auth.getUser(token);
  const caller = authData?.user;
  if (authErr || !caller?.id) {
    return NextResponse.json({ error: "Invalid session." }, { status: 401 });
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const messageId = String(body.messageId || "").trim();
  const action = String(body.action || "").trim();
  const tableName =
    body.table === "dating_messages" ? "dating_messages" : "direct_messages";
  if (!messageId || !["edit", "delete_everyone", "react"].includes(action)) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const { data: existing, error: fetchErr } = await supabase
    .from(tableName)
    .select("*")
    .eq("id", messageId)
    .maybeSingle();

  if (fetchErr || !existing) {
    return NextResponse.json({ error: "Message not found." }, { status: 404 });
  }

  if (action === "react") {
    let authorized = existing.sender_id === caller.id;
    if (!authorized && tableName === "direct_messages") {
      if (existing.recipient_id === caller.id) {
        authorized = true;
      } else if (!existing.recipient_id && existing.recipient_username) {
        const { data: prof } = await supabase
          .from("profiles")
          .select("username")
          .eq("id", caller.id)
          .maybeSingle();
        if (
          prof?.username &&
          prof.username.toLowerCase() === existing.recipient_username.toLowerCase()
        ) {
          authorized = true;
        }
      }
    } else if (!authorized && tableName === "dating_messages" && existing.match_id) {
      const { data: matchRow } = await supabase
        .from("dating_matches")
        .select("user_a_id, user_b_id")
        .eq("id", existing.match_id)
        .maybeSingle();
      if (matchRow && (matchRow.user_a_id === caller.id || matchRow.user_b_id === caller.id)) {
        authorized = true;
      }
    }

    if (!authorized) {
      return NextResponse.json(
        { error: "You are not part of this conversation." },
        { status: 403 }
      );
    }

    const cleanEmoji =
      typeof body.emoji === "string" ? body.emoji.trim().slice(0, 16) : "";
    const curReactions =
      existing.reactions && typeof existing.reactions === "object" && !Array.isArray(existing.reactions)
        ? { ...existing.reactions }
        : {};
    if (!cleanEmoji || curReactions[caller.id] === cleanEmoji) {
      delete curReactions[caller.id];
    } else {
      curReactions[caller.id] = cleanEmoji;
    }

    const { data, error } = await supabase
      .from(tableName)
      .update({ reactions: curReactions })
      .eq("id", messageId)
      .select()
      .maybeSingle();

    if (error && /reactions/i.test(error.message || "")) {
      return NextResponse.json({
        ok: true,
        persisted: "local",
        needsMigration: true,
        reactions: curReactions,
      });
    }
    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || "Could not update reaction." },
        { status: 500 }
      );
    }
    return NextResponse.json({ ok: true, message: data, reactions: curReactions });
  }

  if (existing.sender_id !== caller.id) {
    return NextResponse.json(
      { error: "You can only modify your own messages." },
      { status: 403 }
    );
  }

  if (action === "edit") {
    const newBody = String(body.newBody || "").trim();
    if (!newBody) {
      return NextResponse.json(
        { error: "Message cannot be empty." },
        { status: 400 }
      );
    }

    const createdMs = Date.parse(existing.created_at || "");
    if (Number.isFinite(createdMs) && Date.now() - createdMs > EDIT_WINDOW_MS) {
      return NextResponse.json(
        { error: "Messages can only be edited within 10 minutes of sending." },
        { status: 400 }
      );
    }

    const editedAt = new Date().toISOString();
    let { data, error } = await supabase
      .from(tableName)
      .update({ body: newBody, edited_at: editedAt })
      .eq("id", messageId)
      .eq("sender_id", caller.id)
      .select()
      .maybeSingle();

    if (error && /edited_at/i.test(error.message || "")) {
      const retry = await supabase
        .from(tableName)
        .update({ body: newBody })
        .eq("id", messageId)
        .eq("sender_id", caller.id)
        .select()
        .maybeSingle();
      data = retry.data ? { ...retry.data, edited_at: editedAt } : null;
      error = retry.error;
    }

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || "Could not edit message." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, message: data });
  }

  // action === "delete_everyone"
  let { data, error } = await supabase
    .from(tableName)
    .update(
      tableName === "dating_messages"
        ? { body: DELETED_PLACEHOLDER, is_deleted: true }
        : {
            body: DELETED_PLACEHOLDER,
            is_deleted: true,
            attachment_url: null,
            attachment_type: null,
            attachment_name: null,
          }
    )
    .eq("id", messageId)
    .eq("sender_id", caller.id)
    .select()
    .maybeSingle();

  if (error && /is_deleted|attachment_/i.test(error.message || "")) {
    const retry = await supabase
      .from(tableName)
      .update({ body: DELETED_PLACEHOLDER })
      .eq("id", messageId)
      .eq("sender_id", caller.id)
      .select()
      .maybeSingle();
    data = retry.data ? { ...retry.data, is_deleted: true } : null;
    error = retry.error;
  }

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || "Could not delete message for everyone." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, message: data });
}
