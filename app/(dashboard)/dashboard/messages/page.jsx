"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  fetchDirectMessages,
  sendDirectMessage,
  markMessageRead,
} from "@/lib/data/socialClient";
import { normalizeUsername } from "@/lib/utils/auth";
import { initials } from "@/lib/utils/format";
import {
  AlertIcon,
  MessageSquareIcon,
  PlusIcon,
  SearchIcon,
} from "@/components/ui/Icons";

function formatShortTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString("en-NG", {
      hour: "numeric",
      minute: "2-digit",
    });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate()
  ) {
    return "Yesterday";
  }
  return d.toLocaleDateString("en-NG", { month: "short", day: "numeric" });
}

function formatDayLabel(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-NG", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function formatBubbleTime(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("en-NG", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function getPeerKey(msg, currentUserId) {
  const isMe = msg.sender_id === currentUserId;
  const rawUsername = isMe ? msg.recipient_username : msg.sender_username;
  if (rawUsername) return normalizeUsername(rawUsername);
  const peerId = isMe ? msg.recipient_id : msg.sender_id;
  return peerId || "unknown";
}

function MessagesContent() {
  const searchParams = useSearchParams();
  const { user, profile, showToast } = useAuthGate();

  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  // Active conversation partner (normalized username)
  const [activePeer, setActivePeer] = useState(() => {
    const to = normalizeUsername(searchParams.get("to") || "");
    if (!to) return null;
    return {
      username: to,
      name: searchParams.get("name") || `@${to}`,
    };
  });

  // New chat inline drawer
  const [showNewChat, setShowNewChat] = useState(false);
  const [newChatUsername, setNewChatUsername] = useState("");
  const [newChatError, setNewChatError] = useState("");

  // Composer state
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");

  const threadEndRef = useRef(null);

  // Sync URL ?to=...&name=...
  useEffect(() => {
    const to = normalizeUsername(searchParams.get("to") || "");
    const name = searchParams.get("name") || "";
    if (to) {
      setActivePeer({ username: to, name: name || `@${to}` });
    }
  }, [searchParams]);

  // Initial load + gentle 12s auto-refresh for live chat feel
  useEffect(() => {
    let mounted = true;
    if (!user?.id) return;

    const load = async () => {
      const rows = await fetchDirectMessages(user.id);
      if (!mounted) return;
      setMessages(rows);
      setLoading(false);
    };

    load();
    const interval = setInterval(load, 12000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [user?.id]);

  // Group flat messages into WhatsApp/Messenger-style conversations
  const conversations = useMemo(() => {
    const map = new Map();

    // messages come newest-first from fetchDirectMessages
    for (const msg of messages) {
      const key = getPeerKey(msg, user?.id);
      const isMe = msg.sender_id === user?.id;
      const peerUsername = normalizeUsername(
        isMe ? msg.recipient_username || "" : msg.sender_username || ""
      );
      const peerName = isMe
        ? msg.recipient_name || (peerUsername ? `@${peerUsername}` : "Member")
        : msg.sender_name || (peerUsername ? `@${peerUsername}` : "Member");

      if (!map.has(key)) {
        map.set(key, {
          key,
          username: peerUsername || key,
          name: peerName,
          lastMessage: msg,
          unreadCount: 0,
          messages: [],
        });
      }

      const conv = map.get(key);
      // Prefer a real display name over @username
      if (conv.name.startsWith("@") && peerName && !peerName.startsWith("@")) {
        conv.name = peerName;
      }
      if (!isMe && !msg.is_read) {
        conv.unreadCount += 1;
      }
      conv.messages.push(msg);
    }

    // Ensure activePeer appears in list even if no messages sent yet
    if (activePeer?.username && !map.has(activePeer.username)) {
      map.set(activePeer.username, {
        key: activePeer.username,
        username: activePeer.username,
        name: activePeer.name || `@${activePeer.username}`,
        lastMessage: null,
        unreadCount: 0,
        messages: [],
      });
    }

    // Sort messages oldest -> newest inside each thread, and conversations newest -> oldest
    const list = Array.from(map.values()).map((c) => ({
      ...c,
      messages: [...c.messages].sort(
        (a, b) => new Date(a.created_at) - new Date(b.created_at)
      ),
    }));

    list.sort((a, b) => {
      const tA = a.lastMessage ? new Date(a.lastMessage.created_at).getTime() : Date.now();
      const tB = b.lastMessage ? new Date(b.lastMessage.created_at).getTime() : Date.now();
      return tB - tA;
    });

    return list;
  }, [messages, user?.id, activePeer]);

  const filteredConversations = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        c.lastMessage?.body?.toLowerCase().includes(q)
    );
  }, [conversations, searchTerm]);

  const currentConversation = useMemo(() => {
    if (!activePeer?.username) return null;
    return (
      conversations.find((c) => c.username === activePeer.username) || {
        key: activePeer.username,
        username: activePeer.username,
        name: activePeer.name || `@${activePeer.username}`,
        lastMessage: null,
        unreadCount: 0,
        messages: [],
      }
    );
  }, [conversations, activePeer]);

  // Mark unread messages in the active chat as read automatically
  useEffect(() => {
    if (!currentConversation || !user?.id) return;
    const unread = currentConversation.messages.filter(
      (m) => m.recipient_id === user.id && !m.is_read
    );
    if (unread.length === 0) return;

    unread.forEach((m) => markMessageRead(m.id, user.id));
    const unreadIds = new Set(unread.map((m) => m.id));
    setMessages((prev) =>
      prev.map((m) => (unreadIds.has(m.id) ? { ...m, is_read: true } : m))
    );
  }, [currentConversation, user?.id]);

  // Auto-scroll to bottom of thread when active chat or message count changes
  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [currentConversation?.username, currentConversation?.messages.length]);

  const handleStartNewChat = (e) => {
    e.preventDefault();
    setNewChatError("");
    const clean = normalizeUsername(newChatUsername);
    if (!clean) {
      return setNewChatError("Enter a member's username (without @).");
    }
    if (profile?.username && clean === profile.username.toLowerCase()) {
      return setNewChatError("You cannot start a chat with yourself.");
    }
    setActivePeer({ username: clean, name: `@${clean}` });
    setNewChatUsername("");
    setShowNewChat(false);
  };

  const handleSend = async (e) => {
    if (e) e.preventDefault();
    if (!currentConversation || sending) return;
    setSendError("");

    const cleanBody = draft.trim();
    if (!cleanBody) return;

    const cleanTo = normalizeUsername(currentConversation.username);
    if (profile?.username && cleanTo === profile.username.toLowerCase()) {
      return setSendError("You cannot message yourself.");
    }

    setSending(true);
    const { message, error } = await sendDirectMessage({
      senderId: user.id,
      senderName:
        profile?.full_name || user?.user_metadata?.full_name || "MOUAU Member",
      senderUsername: profile?.username || user?.user_metadata?.username || null,
      recipientUsername: cleanTo,
      recipientName: currentConversation.name || cleanTo,
      body: cleanBody,
    });
    setSending(false);

    if (error) {
      setSendError(error);
      return;
    }

    setMessages((prev) => [message, ...prev]);
    setDraft("");
    showToast(`Sent to @${cleanTo}`);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const totalUnread = conversations.reduce((acc, c) => acc + c.unreadCount, 0);

  return (
    <div className="space-y-4">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
            MOUAU Messenger
          </p>
          <h1 className="mt-0.5 text-xl font-bold tracking-tight text-white sm:text-2xl">
            Chats
            {totalUnread > 0 && (
              <span className="ml-2 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-brand-600 px-1.5 align-middle text-[11px] font-bold text-white">
                {totalUnread}
              </span>
            )}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setShowNewChat((v) => !v)}
          className="btn-primary px-3.5 py-2"
        >
          <PlusIcon className="h-4 w-4" />
          <span>New Chat</span>
        </button>
      </div>

      {/* Inline New Chat Bar */}
      {showNewChat && (
        <form
          onSubmit={handleStartNewChat}
          className="surface-panel flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center"
        >
          <div className="relative flex-1">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
              @
            </span>
            <input
              type="text"
              value={newChatUsername}
              onChange={(e) => {
                setNewChatUsername(normalizeUsername(e.target.value));
                setNewChatError("");
              }}
              placeholder="Enter MOUAU member username (e.g. chinedu_dev)"
              className="w-full rounded-xl border border-white/[0.12] bg-forest-950 py-2 pl-7 pr-3 text-xs text-white placeholder-slate-400 focus:border-brand-500 focus:outline-none"
              autoFocus
            />
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" className="btn-primary px-4 py-2">
              Open Chat
            </button>
            <button
              type="button"
              onClick={() => setShowNewChat(false)}
              className="btn-ghost px-3 py-2"
            >
              Cancel
            </button>
          </div>
          {newChatError && (
            <p className="w-full text-xs text-rose-300 sm:basis-full">
              {newChatError}
            </p>
          )}
        </form>
      )}

      {/* WhatsApp / Facebook Messenger Two-Pane Shell */}
      <div className="overflow-hidden rounded-2xl border border-white/[0.1] bg-forest-900/90 shadow-2xl shadow-black/40 lg:grid lg:h-[620px] lg:grid-cols-12">
        {/* LEFT PANE: Conversation List (hidden on mobile when a chat is open) */}
        <aside
          className={`flex flex-col border-white/[0.08] bg-forest-950/75 lg:col-span-4 lg:border-r ${
            activePeer ? "hidden lg:flex" : "flex min-h-[480px]"
          }`}
        >
          {/* Search Chats */}
          <div className="border-b border-white/[0.08] p-3">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search chats or @username…"
                className="w-full rounded-full border border-white/[0.08] bg-forest-900/90 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-400 focus:border-brand-500/60 focus:outline-none"
              />
            </div>
          </div>

          {/* Chat List */}
          <div className="flex-1 overflow-y-auto overscroll-contain">
            {loading ? (
              <div className="space-y-3 p-4">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="flex animate-pulse items-center gap-3 rounded-xl p-2"
                  >
                    <div className="h-11 w-11 rounded-full bg-white/[0.06]" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3 w-28 rounded bg-white/[0.06]" />
                      <div className="h-2.5 w-44 rounded bg-white/[0.04]" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-600/15 text-brand-400">
                  <MessageSquareIcon className="h-6 w-6" />
                </div>
                <p className="mt-3 text-sm font-semibold text-white">
                  No chats yet
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Tap <strong>New Chat</strong> or visit any MOUAU member&apos;s
                  profile to start messaging.
                </p>
                <button
                  type="button"
                  onClick={() => setShowNewChat(true)}
                  className="btn-primary mt-4 px-4 py-2"
                >
                  Start a Conversation
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-white/[0.04]">
                {filteredConversations.map((conv) => {
                  const isActive = activePeer?.username === conv.username;
                  const lastIsMe = conv.lastMessage?.sender_id === user?.id;
                  return (
                    <li key={conv.key}>
                      <button
                        type="button"
                        onClick={() =>
                          setActivePeer({
                            username: conv.username,
                            name: conv.name,
                          })
                        }
                        className={`flex w-full items-center gap-3 px-3.5 py-3 text-left transition ${
                          isActive
                            ? "bg-brand-600/15"
                            : "hover:bg-white/[0.04]"
                        }`}
                      >
                        {/* Avatar */}
                        <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-600/25 text-xs font-bold text-brand-200 ring-1 ring-brand-500/30">
                          {initials(conv.name.replace(/^@/, ""))}
                          <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-brand-500 ring-2 ring-forest-950" />
                        </div>

                        {/* Name & Preview */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-sm font-semibold text-white">
                              {conv.name}
                            </p>
                            <span
                              className={`shrink-0 text-[10px] ${
                                conv.unreadCount > 0
                                  ? "font-semibold text-brand-400"
                                  : "text-slate-500"
                              }`}
                            >
                              {formatShortTime(conv.lastMessage?.created_at)}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center justify-between gap-2">
                            <p
                              className={`truncate text-xs ${
                                conv.unreadCount > 0
                                  ? "font-medium text-slate-200"
                                  : "text-slate-400"
                              }`}
                            >
                              {conv.lastMessage
                                ? `${lastIsMe ? "You: " : ""}${conv.lastMessage.body}`
                                : `Tap to message @${conv.username}`}
                            </p>
                            {conv.unreadCount > 0 && (
                              <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-brand-500 px-1.5 text-[10px] font-bold text-white">
                                {conv.unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        {/* RIGHT PANE: Active WhatsApp / Messenger Chat Thread */}
        <section
          className={`flex flex-col bg-[#071008] lg:col-span-8 ${
            activePeer ? "flex h-[72dvh] min-h-[480px] lg:h-full" : "hidden lg:flex"
          }`}
        >
          {currentConversation ? (
            <>
              {/* Chat Top Bar */}
              <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] bg-forest-900/95 px-3.5 py-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActivePeer(null)}
                    aria-label="Back to chats"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-300 transition hover:bg-white/[0.08] hover:text-white lg:hidden"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="h-5 w-5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                    >
                      <path
                        d="M15 18l-6-6 6-6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>

                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-600/25 text-xs font-bold text-brand-200 ring-1 ring-brand-500/30">
                    {initials(currentConversation.name.replace(/^@/, ""))}
                  </div>

                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">
                      {currentConversation.name}
                    </p>
                    <Link
                      href={`/people/${currentConversation.username}`}
                      className="block truncate text-[11px] text-brand-400 hover:underline"
                    >
                      @{currentConversation.username} · View profile
                    </Link>
                  </div>
                </div>

                <Link
                  href={`/people/${currentConversation.username}`}
                  className="btn-secondary hidden px-3 py-1.5 text-[11px] sm:inline-flex"
                >
                  Profile
                </Link>
              </div>

              {/* Chat Wallpaper & Bubbles */}
              <div
                className="flex-1 space-y-2.5 overflow-y-auto overscroll-contain px-3.5 py-4 sm:px-5"
                style={{
                  backgroundImage:
                    "radial-gradient(rgba(29, 157, 33, 0.06) 1px, transparent 1px)",
                  backgroundSize: "18px 18px",
                }}
              >
                {currentConversation.messages.length === 0 ? (
                  <div className="mx-auto my-10 max-w-xs rounded-2xl border border-white/[0.08] bg-forest-900/90 p-5 text-center">
                    <p className="text-xs font-semibold text-white">
                      Say hello to {currentConversation.name}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                      Messages sent here appear in a private chat thread between
                      you and @{currentConversation.username}.
                    </p>
                  </div>
                ) : (
                  currentConversation.messages.map((msg, idx) => {
                    const isMe = msg.sender_id === user?.id;
                    const prevMsg = currentConversation.messages[idx - 1];
                    const showDateDivider =
                      !prevMsg ||
                      new Date(prevMsg.created_at).toDateString() !==
                        new Date(msg.created_at).toDateString();

                    return (
                      <div key={msg.id} className="space-y-2.5">
                        {showDateDivider && (
                          <div className="flex justify-center py-1">
                            <span className="rounded-full border border-white/[0.08] bg-forest-900/90 px-3 py-0.5 text-[10px] font-medium text-slate-400">
                              {formatDayLabel(msg.created_at)}
                            </span>
                          </div>
                        )}

                        <div
                          className={`flex ${
                            isMe ? "justify-end" : "justify-start"
                          }`}
                        >
                          <div
                            className={`max-w-[82%] rounded-2xl px-3.5 py-2 shadow-sm sm:max-w-[72%] ${
                              isMe
                                ? "rounded-br-sm bg-brand-600 text-white"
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
                              <span>{formatBubbleTime(msg.created_at)}</span>
                              {isMe && (
                                <span
                                  aria-label={msg.is_read ? "Read" : "Sent"}
                                  className={
                                    msg.is_read
                                      ? "font-bold text-emerald-200"
                                      : "text-white/70"
                                  }
                                >
                                  ✓✓
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={threadEndRef} />
              </div>

              {/* Send Error Banner */}
              {sendError && (
                <div
                  role="alert"
                  className="mx-3.5 mb-2 flex items-center gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
                >
                  <AlertIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>{sendError}</span>
                </div>
              )}

              {/* Sticky Bottom WhatsApp/Messenger Composer */}
              <form
                onSubmit={handleSend}
                className="flex items-end gap-2 border-t border-white/[0.08] bg-forest-900/95 px-3 py-2.5 sm:px-4"
              >
                <textarea
                  rows={1}
                  maxLength={1000}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={`Message ${currentConversation.name}…`}
                  className="max-h-28 min-h-[40px] flex-1 resize-none rounded-2xl border border-white/[0.1] bg-forest-950 px-4 py-2.5 text-xs text-white placeholder-slate-400 focus:border-brand-500 focus:outline-none sm:text-sm"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  aria-label="Send message"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white shadow-md shadow-brand-950/40 transition hover:bg-brand-500 active:scale-95 disabled:opacity-40"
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
            </>
          ) : (
            /* Empty Desktop Right Pane */
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-600/15 text-brand-400 ring-1 ring-brand-500/25">
                <MessageSquareIcon className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-white">
                MOUAU Connect Messenger
              </h2>
              <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-slate-400">
                Select a conversation on the left or click{" "}
                <strong className="text-slate-200">New Chat</strong> to message
                students, sellers, landlords, and businesses around Umudike.
              </p>
              <button
                type="button"
                onClick={() => setShowNewChat(true)}
                className="btn-primary mt-5 px-5 py-2.5"
              >
                <PlusIcon className="h-4 w-4" />
                <span>Start New Chat</span>
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default function DashboardMessagesPage() {
  return (
    <Suspense
      fallback={
        <div className="surface-panel p-6 text-xs text-slate-400">
          Loading chats…
        </div>
      }
    >
      <MessagesContent />
    </Suspense>
  );
}
