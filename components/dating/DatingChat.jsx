"use client";

import { useEffect, useRef, useState } from "react";
import {
  fetchDatingChatsSummary,
  fetchDatingMessages,
  markDatingMessagesRead,
  sendDatingMessage,
} from "@/lib/data/datingClient";
import { DatingProfileModal } from "@/components/dating/DatingProfileModal";
import { initials } from "@/lib/utils/format";
import {
  EyeIcon,
  EyeOffIcon,
  HeartIcon,
  MessageSquareIcon,
} from "@/components/ui/Icons";

const QUICK_EMOJIS = ["❤️", "😍", "😂", "🔥", "👋", "😊", "🙏", "🎉"];

function formatTime(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("en-NG", {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function DatingChat({ userId, peer, onBack, showToast }) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [showEmojis, setShowEmojis] = useState(false);
  const [viewingPeer, setViewingPeer] = useState(false);
  const endRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    let active = true;
    if (!userId || !peer?.user_id) return;

    const load = async () => {
      const rows = await fetchDatingMessages(userId, peer.user_id);
      if (!active) return;
      setMessages(rows);
      setLoading(false);
      await markDatingMessagesRead(userId, peer.user_id);
    };

    load();
    const timer = setInterval(load, 6000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [userId, peer?.user_id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSend = async (e) => {
    if (e) e.preventDefault();
    const clean = draft.trim();
    if (!clean || sending) return;

    setSending(true);
    setShowEmojis(false);
    const tempId = `opt-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        sender_id: userId,
        recipient_id: peer.user_id,
        body: clean,
        is_read: false,
        created_at: new Date().toISOString(),
        _optimistic: true,
      },
    ]);
    setDraft("");

    const { message, error } = await sendDatingMessage(userId, peer.user_id, clean);
    setSending(false);

    if (error) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setDraft(clean);
      showToast(
        /dating_messages/.test(error)
          ? "Run SQL migration 018 in Supabase to activate Dating Chat."
          : error
      );
      return;
    }

    setMessages((prev) => prev.map((m) => (m.id === tempId ? message : m)));
    inputRef.current?.focus();
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="mx-auto flex h-[calc(100dvh-13rem)] min-h-[460px] max-h-[680px] max-w-2xl flex-col overflow-hidden rounded-2xl border border-rose-400/20 bg-forest-950 shadow-2xl">
      {/* Dating Chat Header */}
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] bg-gradient-to-r from-forest-900 via-forest-900 to-rose-950/40 px-3.5 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to matches"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-200 transition hover:bg-white/[0.08] hover:text-white"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
            >
              <path d="M15 18l-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          <button
            type="button"
            onClick={() => setViewingPeer(true)}
            className="flex min-w-0 items-center gap-2.5 text-left transition hover:opacity-90"
          >
            {peer.photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={peer.photo_url}
                alt={peer.display_name}
                className="h-10 w-10 shrink-0 rounded-full border border-rose-400/40 object-cover"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-500/20 text-xs font-bold text-rose-200">
                {initials(peer.display_name)}
              </div>
            )}

            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">
                {peer.display_name}
                {peer.age ? `, ${peer.age}` : ""}
              </p>
              <p className="inline-flex items-center gap-1 text-[11px] text-rose-300">
                <HeartIcon className="h-3 w-3" />
                <span>Tap to view profile</span>
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Messages Thread */}
      <div className="flex-1 space-y-2.5 overflow-y-auto overscroll-contain px-3.5 py-4 sm:px-5">
        {loading ? (
          <p className="py-10 text-center text-xs text-slate-400">Loading chat…</p>
        ) : messages.length === 0 ? (
          <div className="mx-auto my-10 max-w-xs rounded-2xl border border-rose-400/15 bg-forest-900/80 p-5 text-center">
            <HeartIcon className="mx-auto h-6 w-6 text-rose-400" />
            <p className="mt-2 text-xs font-semibold text-white">
              You matched with {peer.display_name}!
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              This chat stays strictly inside MOUAU Dating — separate from your business messages.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = msg.sender_id === userId;
            return (
              <div
                key={msg.id}
                className={`flex ${isMe ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[82%] rounded-2xl px-3.5 py-2 shadow-sm sm:max-w-[72%] ${
                    isMe
                      ? "rounded-br-sm bg-gradient-to-r from-rose-500 to-pink-600 text-white"
                      : "rounded-bl-sm border border-white/[0.08] bg-forest-900 text-slate-100"
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed">
                    {msg.body}
                  </p>
                  <div
                    className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                      isMe ? "text-white/75" : "text-slate-400"
                    }`}
                  >
                    <span>
                      {msg._optimistic ? "Sending…" : formatTime(msg.created_at)}
                    </span>
                    {isMe && !msg._optimistic && (
                      <span
                        title={msg.is_read ? "Seen" : "Sent"}
                        className={msg.is_read ? "text-rose-100" : "text-white/65"}
                      >
                        {msg.is_read ? (
                          <EyeIcon className="h-3.5 w-3.5" />
                        ) : (
                          <EyeOffIcon className="h-3.5 w-3.5" />
                        )}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {/* Quick Emojis */}
      {showEmojis && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-white/[0.08] bg-forest-900/95 px-3 py-2">
          {QUICK_EMOJIS.map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => {
                setDraft((d) => `${d}${em}`);
                inputRef.current?.focus();
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-base hover:bg-white/[0.08]"
            >
              {em}
            </button>
          ))}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSend}
        className="flex items-end gap-2 border-t border-white/[0.08] bg-forest-900/95 px-3 py-2.5"
      >
        <button
          type="button"
          onClick={() => setShowEmojis((v) => !v)}
          aria-label="Emoji"
          className="flex h-10 w-9 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-white/[0.06] hover:text-white"
        >
          😊
        </button>
        <textarea
          ref={inputRef}
          rows={1}
          maxLength={1500}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={`Message ${peer.display_name}…`}
          className="max-h-24 min-h-[40px] flex-1 resize-none rounded-2xl border border-white/[0.1] bg-forest-950 px-3.5 py-2.5 text-xs text-white placeholder-slate-400 focus:border-rose-400 focus:outline-none sm:text-sm"
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          aria-label="Send dating message"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-rose-500 to-pink-600 text-white shadow-md transition active:scale-95 disabled:opacity-40"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5 translate-x-[1px]"
            fill="currentColor"
          >
            <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
          </svg>
        </button>
      </form>

      {viewingPeer && (
        <DatingProfileModal
          person={peer}
          currentUserId={userId}
          isMatched
          canLike={false}
          onClose={() => setViewingPeer(false)}
          showToast={showToast}
        />
      )}
    </div>
  );
}

/* --------------------- Dating Chats Inbox (Chat Tab) --------------------- */
export function DatingChatsInbox({ userId, refreshKey, onOpenChat }) {
  const [chats, setChats] = useState(null);

  useEffect(() => {
    let active = true;
    fetchDatingChatsSummary(userId).then((rows) => {
      if (active) setChats(rows);
    });
    return () => {
      active = false;
    };
  }, [userId, refreshKey]);

  if (chats === null) {
    return <div className="surface-panel h-40 animate-pulse bg-white/[0.03]" />;
  }

  if (chats.length === 0) {
    return (
      <div className="surface-panel mx-auto max-w-sm p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/15 text-rose-300">
          <MessageSquareIcon className="h-6 w-6" />
        </div>
        <p className="mt-3 text-sm font-semibold text-white">No dating chats yet</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-400">
          Match with someone in Discover or Liked You and your private dating chats will appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="surface-panel mx-auto max-w-2xl overflow-hidden">
      <div className="border-b border-white/[0.08] px-4 py-3">
        <p className="text-xs font-semibold text-white">Private Dating Chats</p>
        <p className="text-[11px] text-slate-400">
          Separate from your MOUAU Connect business messages
        </p>
      </div>
      <ul className="divide-y divide-white/[0.05]">
        {chats.map((chat) => {
          const lastIsMe = chat.lastMessage?.sender_id === userId;
          return (
            <li key={chat.user_id}>
              <button
                type="button"
                onClick={() => onOpenChat?.(chat)}
                className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-white/[0.04]"
              >
                {chat.photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={chat.photo_url}
                    alt={chat.display_name}
                    className="h-12 w-12 shrink-0 rounded-full border border-rose-400/30 object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-rose-500/20 text-xs font-bold text-rose-200">
                    {initials(chat.display_name)}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-white">
                      {chat.display_name}
                      {chat.age ? `, ${chat.age}` : ""}
                    </p>
                    <span className="shrink-0 text-[10px] text-slate-500">
                      {chat.lastMessage
                        ? formatTime(chat.lastMessage.created_at)
                        : "New match"}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <p
                      className={`truncate text-xs ${
                        chat.unreadCount > 0
                          ? "font-medium text-white"
                          : "text-slate-400"
                      }`}
                    >
                      {chat.lastMessage
                        ? `${lastIsMe ? "You: " : ""}${chat.lastMessage.body}`
                        : "Tap to start chatting ❤️"}
                    </p>
                    {chat.unreadCount > 0 && (
                      <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">
                        {chat.unreadCount}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
