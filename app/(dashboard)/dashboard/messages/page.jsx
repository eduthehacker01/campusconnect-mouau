"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  fetchDirectMessages,
  sendDirectMessage,
  markMessageRead,
} from "@/lib/data/socialClient";
import { normalizeUsername } from "@/lib/utils/auth";
import { INPUT_CLASS } from "@/lib/utils/format";
import { Badge } from "@/components/ui/Badge";
import { AlertIcon, MessageSquareIcon } from "@/components/ui/Icons";

function MessagesContent() {
  const searchParams = useSearchParams();
  const { user, profile, showToast } = useAuthGate();

  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("inbox"); // inbox | sent

  const [recipientUsername, setRecipientUsername] = useState(
    normalizeUsername(searchParams.get("to") || "")
  );
  const [recipientName, setRecipientName] = useState(
    searchParams.get("name") || ""
  );
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const to = searchParams.get("to");
    const name = searchParams.get("name");
    if (to) setRecipientUsername(normalizeUsername(to));
    if (name) setRecipientName(name);
  }, [searchParams]);

  useEffect(() => {
    let mounted = true;
    if (!user?.id) return;
    fetchDirectMessages(user.id).then((rows) => {
      if (!mounted) return;
      setMessages(rows);
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const inbox = messages.filter((m) => m.recipient_id === user?.id);
  const sent = messages.filter((m) => m.sender_id === user?.id);
  const activeList = tab === "inbox" ? inbox : sent;

  const handleSend = async (e) => {
    e.preventDefault();
    setError("");
    const cleanTo = normalizeUsername(recipientUsername);
    if (!cleanTo) {
      return setError("Please enter the recipient's username (without @).");
    }
    if (
      profile?.username &&
      cleanTo === profile.username.toLowerCase()
    ) {
      return setError("You cannot send a direct message to yourself.");
    }
    if (!body.trim()) {
      return setError("Please write a message before sending.");
    }

    setSending(true);
    const { message, error: sendErr } = await sendDirectMessage({
      senderId: user.id,
      senderName:
        profile?.full_name || user?.user_metadata?.full_name || "MOUAU Member",
      senderUsername: profile?.username || user?.user_metadata?.username || null,
      recipientUsername: cleanTo,
      recipientName: recipientName || cleanTo,
      body,
    });
    setSending(false);

    if (sendErr) {
      return setError(sendErr);
    }

    setMessages((prev) => [message, ...prev]);
    setBody("");
    setTab("sent");
    showToast(`Message sent to @${cleanTo}.`);
  };

  const handleMarkRead = async (msg) => {
    if (msg.is_read || msg.recipient_id !== user?.id) return;
    await markMessageRead(msg.id, user.id);
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, is_read: true } : m))
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
          Private Messaging
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
          Direct Messages
        </h1>
      </div>

      {/* Compose Message */}
      <form
        onSubmit={handleSend}
        className="surface-panel space-y-3.5 p-5"
        noValidate
      >
        <h2 className="text-sm font-semibold text-white">Send a Message</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="dm-to"
              className="mb-1 block text-xs font-medium text-slate-300"
            >
              Recipient Username
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                @
              </span>
              <input
                id="dm-to"
                value={recipientUsername}
                onChange={(e) => {
                  setRecipientUsername(normalizeUsername(e.target.value));
                  setRecipientName("");
                }}
                placeholder="e.g. chinedu_dev"
                className={`${INPUT_CLASS} pl-7`}
              />
            </div>
          </div>
          {recipientName && (
            <div className="flex items-end pb-2 text-xs text-slate-400">
              Messaging <strong className="ml-1 text-white">{recipientName}</strong>
            </div>
          )}
        </div>

        <div>
          <label
            htmlFor="dm-body"
            className="mb-1 block text-xs font-medium text-slate-300"
          >
            Message
          </label>
          <textarea
            id="dm-body"
            rows={3}
            maxLength={1000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write a polite, clear message…"
            className={INPUT_CLASS}
          />
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
          >
            <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button type="submit" disabled={sending} className="btn-primary px-5">
            {sending ? "Sending…" : "Send Message"}
          </button>
        </div>
      </form>

      {/* Inbox / Sent List */}
      <section className="surface-panel p-5">
        <div className="flex items-center gap-2 border-b border-white/[0.06] pb-3.5">
          <button
            type="button"
            onClick={() => setTab("inbox")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
              tab === "inbox"
                ? "bg-brand-600 text-white"
                : "border border-white/[0.08] bg-forest-950 text-slate-300 hover:text-white"
            }`}
          >
            Inbox ({inbox.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("sent")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
              tab === "sent"
                ? "bg-brand-600 text-white"
                : "border border-white/[0.08] bg-forest-950 text-slate-300 hover:text-white"
            }`}
          >
            Sent ({sent.length})
          </button>
        </div>

        {loading ? (
          <p className="mt-5 text-xs text-slate-400">Loading messages…</p>
        ) : activeList.length === 0 ? (
          <div className="mt-5 rounded-xl border border-white/[0.06] bg-forest-950/60 p-8 text-center text-xs text-slate-400">
            <MessageSquareIcon className="mx-auto h-5 w-5 text-slate-500" />
            <p className="mt-2">
              {tab === "inbox"
                ? "No received messages yet."
                : "You haven't sent any messages yet."}
            </p>
          </div>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {activeList.map((msg) => {
              const isInbox = tab === "inbox";
              const peerName = isInbox ? msg.sender_name : msg.recipient_name;
              const peerUsername = isInbox
                ? msg.sender_username
                : msg.recipient_username;

              return (
                <li
                  key={msg.id}
                  onClick={() => handleMarkRead(msg)}
                  className={`rounded-xl border p-4 transition ${
                    isInbox && !msg.is_read
                      ? "border-brand-500/40 bg-brand-600/[0.08]"
                      : "border-white/[0.06] bg-forest-950/60"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-white">
                        {isInbox ? "From" : "To"}: {peerName || `@${peerUsername}`}
                      </span>
                      {peerUsername && (
                        <Link
                          href={`/people/${peerUsername}`}
                          className="text-[11px] text-brand-400 hover:underline"
                        >
                          @{peerUsername}
                        </Link>
                      )}
                      {isInbox && !msg.is_read && (
                        <Badge variant="brand">New</Badge>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {new Date(msg.created_at).toLocaleString("en-NG", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-slate-300 sm:text-sm">
                    {msg.body}
                  </p>
                  {isInbox && peerUsername && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRecipientUsername(peerUsername);
                        setRecipientName(peerName || "");
                      }}
                      className="mt-2.5 text-[11px] font-medium text-brand-400 hover:text-brand-300"
                    >
                      Reply to @{peerUsername} →
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function DashboardMessagesPage() {
  return (
    <Suspense
      fallback={
        <div className="surface-panel p-6 text-xs text-slate-400">
          Loading messages…
        </div>
      }
    >
      <MessagesContent />
    </Suspense>
  );
}
