"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  blockDatingUser,
  deleteDatingMessageForEveryone,
  deleteDatingMessageForMe,
  editDatingMessage,
  fetchDatingChatsSummary,
  fetchDatingMessages,
  markDatingMessagesRead,
  sendDatingMessage,
  unmatchDatingUser,
} from "@/lib/data/datingClient";
import { DatingProfileModal } from "@/components/dating/DatingProfileModal";
import { initials } from "@/lib/utils/format";
import {
  CloseIcon,
  EyeIcon,
  EyeOffIcon,
  HeartIcon,
  MessageSquareIcon,
} from "@/components/ui/Icons";

const QUICK_EMOJIS = ["❤️", "😍", "😂", "🔥", "👋", "😊", "🙏", "🎉"];
const EDIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const DELETED_TEXT = "🚫 This message was deleted";

function isWithinEditWindow(createdAt) {
  const ms = Date.parse(createdAt || "");
  if (!Number.isFinite(ms)) return false;
  return Date.now() - ms <= EDIT_WINDOW_MS;
}

function buildIcebreakers(peer) {
  const name = peer?.display_name || "there";
  return [
    `Hey ${name}! Really glad we matched. How's your day going? 😊`,
    `Quick question — what's your favorite spot to unwind around Umudike?`,
    `If we went for suya or smoothies this weekend, what's your go-to order? 🔥`,
  ];
}

function formatTime(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("en-NG", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatDateLabel(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const msgDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((today - msgDay) / 86400000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return d.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: d.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
}

export function DatingChat({
  userId,
  me,
  peer,
  onBack,
  onMessagesRead,
  onUnmatched,
  showToast,
}) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [showEmojis, setShowEmojis] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [viewingPeer, setViewingPeer] = useState(false);

  // Reply, edit, delete, copy & gesture state
  const [replyingTo, setReplyingTo] = useState(null); // { id, sender, body }
  const [editingMsg, setEditingMsg] = useState(null);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState(null);
  const [hiddenMsgIds, setHiddenMsgIds] = useState(() => new Set());
  const [swipeState, setSwipeState] = useState({ id: null, offset: 0 });

  const endRef = useRef(null);
  const inputRef = useRef(null);
  const menuOpenedAtRef = useRef(0);
  const gestureRef = useRef({
    msg: null,
    canReply: false,
    startX: 0,
    startY: 0,
    mode: null,
    offset: 0,
    hapticFired: false,
    holdTimer: null,
  });

  // Lock body scroll on mobile while Dating Chat is open so only the thread scrolls
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.innerWidth < 640) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prev;
      };
    }
  }, []);

  useEffect(() => {
    if (!userId || typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(`mouau_dating_hidden_msgs_${userId}`);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) setHiddenMsgIds(new Set(parsed));
    } catch {}
  }, [userId]);

  useEffect(() => {
    if (!openMenuId) return;
    const onDocClick = () => {
      if (Date.now() - menuOpenedAtRef.current < 350) return;
      setOpenMenuId(null);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpenMenuId(null);
    };
    window.addEventListener("click", onDocClick);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", onDocClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [openMenuId]);

  const icebreakers = useMemo(() => buildIcebreakers(peer), [peer]);

  useEffect(() => {
    let active = true;
    if (!userId || !peer?.user_id) return;

    const load = async () => {
      const rows = await fetchDatingMessages(userId, peer.user_id);
      if (!active) return;
      setMessages(rows);
      setLoading(false);
      await markDatingMessagesRead(userId, peer.user_id);
      onMessagesRead?.();
    };

    load();
    const timer = setInterval(load, 4000);

    const supabase = getSupabaseBrowserClient();
    let channel = null;
    if (supabase) {
      channel = supabase
        .channel(`dating-chat-${userId}-${peer.user_id}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "dating_messages",
          },
          (payload) => {
            const m = payload.new || payload.old;
            if (
              m &&
              ((m.sender_id === peer.user_id && m.recipient_id === userId) ||
                (m.sender_id === userId && m.recipient_id === peer.user_id))
            ) {
              load();
            }
          }
        )
        .subscribe();
    }

    return () => {
      active = false;
      clearInterval(timer);
      if (channel && supabase) supabase.removeChannel(channel);
    };
  }, [userId, peer?.user_id, onMessagesRead]);

  const visibleMessages = useMemo(
    () =>
      messages.filter((m) => {
        const isMe = m.sender_id === userId;
        return !(
          hiddenMsgIds.has(m.id) ||
          (isMe && m.deleted_for_sender) ||
          (!isMe && m.deleted_for_recipient)
        );
      }),
    [messages, userId, hiddenMsgIds]
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [visibleMessages.length]);

  const sendText = async (rawText) => {
    const clean = rawText.trim();
    if (!clean || sending) return;

    if (editingMsg) {
      if (!isWithinEditWindow(editingMsg.created_at)) {
        setEditingMsg(null);
        setDraft("");
        showToast?.("Messages can only be edited within 10 minutes of sending.");
        return;
      }
      if (clean === (editingMsg.body || "").trim()) {
        setEditingMsg(null);
        setDraft("");
        return;
      }
      setSending(true);
      setShowEmojis(false);
      const targetId = editingMsg.id;
      const { message: updated, error } = await editDatingMessage(
        targetId,
        userId,
        clean
      );
      setSending(false);
      if (error) {
        showToast?.(error);
        return;
      }
      setMessages((prev) =>
        prev.map((m) =>
          m.id === targetId
            ? {
                ...m,
                ...(updated || {}),
                body: clean,
                edited_at: updated?.edited_at || new Date().toISOString(),
              }
            : m
        )
      );
      setEditingMsg(null);
      setDraft("");
      showToast?.("Message edited");
      inputRef.current?.focus();
      return;
    }

    setSending(true);
    setShowEmojis(false);
    const activeReply = replyingTo;
    const tempId = `opt-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        sender_id: userId,
        recipient_id: peer.user_id,
        body: clean,
        reply_to_id: activeReply?.id || null,
        reply_to_sender: activeReply?.sender || null,
        reply_to_body: activeReply?.body || null,
        is_read: false,
        created_at: new Date().toISOString(),
        _optimistic: true,
      },
    ]);
    setDraft("");
    setReplyingTo(null);

    const { message, error } = await sendDatingMessage(
      userId,
      peer.user_id,
      clean,
      activeReply
    );
    setSending(false);

    if (error) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setDraft(clean);
      if (activeReply) setReplyingTo(activeReply);
      showToast?.(
        /dating_messages/.test(error)
          ? "Run SQL migration 018 in Supabase to activate Dating Chat."
          : error
      );
      return;
    }

    setMessages((prev) => prev.map((m) => (m.id === tempId ? message : m)));
    inputRef.current?.focus();
  };

  const handleSend = (e) => {
    if (e) e.preventDefault();
    sendText(draft);
  };

  const handleStartReply = (msg) => {
    const isMe = msg.sender_id === userId;
    setEditingMsg(null);
    setOpenMenuId(null);
    setReplyingTo({
      id: msg.id,
      sender: isMe ? "You" : peer.display_name || "Match",
      body: String(msg.body || "").slice(0, 120),
    });
    inputRef.current?.focus();
  };

  const handleCopy = async (msg) => {
    setOpenMenuId(null);
    const text = String(msg?.body || "").trim();
    if (!text) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      showToast?.("Message copied");
    } catch {
      showToast?.("Could not copy message.");
    }
  };

  const handleStartEdit = (msg) => {
    if (!isWithinEditWindow(msg.created_at)) {
      setOpenMenuId(null);
      showToast?.("Messages can only be edited within 10 minutes of sending.");
      return;
    }
    setReplyingTo(null);
    setOpenMenuId(null);
    setEditingMsg(msg);
    setDraft(msg.body || "");
    inputRef.current?.focus();
  };

  const handleDeleteForEveryone = async (msg) => {
    setOpenMenuId(null);
    const { message: updated, error } = await deleteDatingMessageForEveryone(
      msg.id,
      userId
    );
    if (error) {
      showToast?.(error);
      return;
    }
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msg.id
          ? {
              ...m,
              ...(updated || {}),
              body: DELETED_TEXT,
              is_deleted: true,
            }
          : m
      )
    );
    if (editingMsg?.id === msg.id) {
      setEditingMsg(null);
      setDraft("");
    }
    showToast?.("Message deleted for everyone");
  };

  const handleDeleteForMe = async (msg) => {
    setOpenMenuId(null);
    const isMe = msg.sender_id === userId;
    setHiddenMsgIds((prev) => {
      const next = new Set(prev);
      next.add(msg.id);
      try {
        window.localStorage.setItem(
          `mouau_dating_hidden_msgs_${userId}`,
          JSON.stringify(Array.from(next))
        );
      } catch {}
      return next;
    });
    if (editingMsg?.id === msg.id) {
      setEditingMsg(null);
      setDraft("");
    }
    if (replyingTo?.id === msg.id) {
      setReplyingTo(null);
    }
    await deleteDatingMessageForMe(msg.id, userId, isMe);
    showToast?.("Message removed for you");
  };

  const openActionsMenu = (msgId) => {
    menuOpenedAtRef.current = Date.now();
    setOpenMenuId(msgId);
  };

  const cancelHoldTimer = () => {
    if (gestureRef.current.holdTimer) {
      clearTimeout(gestureRef.current.holdTimer);
      gestureRef.current.holdTimer = null;
    }
  };

  const handlePointerDown = (e, msg, canReply) => {
    if (msg._optimistic) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    cancelHoldTimer();
    const isInteractive = Boolean(
      e.target?.closest?.("a, button, input, textarea")
    );
    gestureRef.current = {
      msg,
      canReply,
      startX: e.clientX,
      startY: e.clientY,
      mode: null,
      offset: 0,
      hapticFired: false,
      holdTimer: isInteractive
        ? null
        : setTimeout(() => {
            if (gestureRef.current.mode === null) {
              navigator.vibrate?.(20);
              openActionsMenu(msg.id);
              gestureRef.current.mode = "held";
            }
          }, 420),
    };
  };

  const handlePointerMove = (e) => {
    const g = gestureRef.current;
    if (!g.msg || g.mode === "scroll" || g.mode === "held") return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (Math.hypot(dx, dy) > 8) cancelHoldTimer();

    if (g.mode === null) {
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
        g.mode = "scroll";
        return;
      }
      if (g.canReply && dx > 10 && dx > Math.abs(dy) * 1.2) {
        g.mode = "swipe";
      }
    }
    if (g.mode === "swipe") {
      const clamped = Math.min(72, Math.max(0, dx * 0.72));
      g.offset = clamped;
      if (clamped >= 46 && !g.hapticFired) {
        g.hapticFired = true;
        navigator.vibrate?.(15);
      }
      setSwipeState({ id: g.msg.id, offset: clamped });
    }
  };

  const handlePointerEnd = () => {
    cancelHoldTimer();
    const g = gestureRef.current;
    if (g.mode === "swipe" && g.msg && g.canReply && g.offset >= 46) {
      handleStartReply(g.msg);
    }
    gestureRef.current.msg = null;
    gestureRef.current.mode = null;
    gestureRef.current.offset = 0;
    gestureRef.current.hapticFired = false;
    setSwipeState((prev) => (prev.id ? { id: null, offset: 0 } : prev));
  };

  const jumpToMessage = (targetId) => {
    if (!targetId) return;
    const el = document.getElementById(`dating-msg-${targetId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedMsgId(targetId);
    setTimeout(() => {
      setHighlightedMsgId((cur) => (cur === targetId ? null : cur));
    }, 1600);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendText(draft);
    }
  };

  const handleUnmatch = async () => {
    setShowMenu(false);
    if (!window.confirm(`Unmatch ${peer.display_name}? You will no longer be able to chat.`)) {
      return;
    }
    const { error } = await unmatchDatingUser(userId, peer.user_id);
    if (error) return showToast(error);
    showToast(`Unmatched ${peer.display_name}.`);
    onUnmatched?.(peer.user_id);
  };

  const handleBlock = async () => {
    setShowMenu(false);
    if (
      !window.confirm(
        `Block ${peer.display_name}? They will be unmatched and hidden from your Discover, Likes, and Chat.`
      )
    ) {
      return;
    }
    const { error } = await blockDatingUser(userId, peer.user_id);
    showToast(error || `${peer.display_name} has been blocked.`);
    onUnmatched?.(peer.user_id);
  };

  return (
    <div className="fixed inset-x-0 bottom-0 top-[57px] z-40 flex flex-col overflow-hidden bg-forest-950 sm:static sm:inset-auto sm:z-auto sm:mx-auto sm:h-[calc(100dvh-10rem)] sm:min-h-[540px] sm:max-h-[820px] sm:w-full sm:max-w-5xl sm:rounded-2xl sm:border sm:border-rose-400/20 sm:shadow-2xl">
      {/* Dating Chat Header */}
      <div className="relative flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.08] bg-gradient-to-r from-forest-900 via-forest-900 to-rose-950/40 px-3.5 py-3">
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

        {/* Safety Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowMenu((v) => !v)}
            aria-label="Chat options"
            className="flex h-9 w-9 items-center justify-center rounded-full text-slate-300 transition hover:bg-white/[0.08] hover:text-white"
          >
            ⋮
          </button>
          {showMenu && (
            <div className="surface-panel absolute right-0 top-11 z-30 w-44 overflow-hidden border border-white/[0.12] py-1 shadow-2xl">
              <button
                type="button"
                onClick={() => {
                  setShowMenu(false);
                  setViewingPeer(true);
                }}
                className="block w-full px-3.5 py-2 text-left text-xs text-slate-200 hover:bg-white/[0.06]"
              >
                View profile
              </button>
              <button
                type="button"
                onClick={handleUnmatch}
                className="block w-full px-3.5 py-2 text-left text-xs text-amber-300 hover:bg-white/[0.06]"
              >
                Unmatch
              </button>
              <button
                type="button"
                onClick={handleBlock}
                className="block w-full px-3.5 py-2 text-left text-xs text-rose-300 hover:bg-rose-500/10"
              >
                Block user
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Messages Thread (only this section scrolls) */}
      <div className="flex-1 space-y-2.5 overflow-y-auto overscroll-contain px-3 py-4 sm:px-5">
        {loading ? (
          <p className="py-10 text-center text-xs text-slate-400">Loading chat…</p>
        ) : visibleMessages.length === 0 ? (
          <div className="mx-auto my-6 max-w-sm space-y-4">
            <div className="rounded-2xl border border-rose-400/20 bg-forest-900/80 p-5 text-center">
              <HeartIcon className="mx-auto h-6 w-6 text-rose-400" />
              <p className="mt-2 text-sm font-semibold text-white">
                You matched with {peer.display_name}!
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                Break the ice with a friendly opener below — this chat stays strictly inside MOUAU Dating.
              </p>
            </div>

            <div className="space-y-1.5">
              <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                1-Tap Icebreakers
              </p>
              {icebreakers.map((line) => (
                <button
                  key={line}
                  type="button"
                  onClick={() => sendText(line)}
                  className="block w-full rounded-xl border border-rose-400/20 bg-rose-500/[0.07] px-3.5 py-2.5 text-left text-xs text-slate-200 transition hover:border-rose-400/45 hover:bg-rose-500/15"
                >
                  {line}
                </button>
              ))}
            </div>
          </div>
        ) : (
          visibleMessages.map((msg, idx) => {
            const isMe = msg.sender_id === userId;
            const isDeleted = Boolean(msg.is_deleted) || msg.body === DELETED_TEXT;
            const canEdit =
              isMe && !isDeleted && !msg._optimistic && isWithinEditWindow(msg.created_at);
            const canReply = !isDeleted && !msg._optimistic;
            const menuOpen = openMenuId === msg.id;
            const menuPosClass = idx < 2 ? "top-8" : "bottom-8";
            const swipeOffset = swipeState.id === msg.id ? swipeState.offset : 0;

            const dayLabel = formatDateLabel(msg.created_at);
            const prevDay =
              idx > 0 ? formatDateLabel(visibleMessages[idx - 1].created_at) : null;
            const showDate = dayLabel && dayLabel !== prevDay;

            return (
              <div key={msg.id}>
                {showDate && (
                  <div className="my-2.5 flex justify-center">
                    <span className="rounded-full bg-white/[0.06] px-3 py-0.5 text-[10px] font-medium text-slate-400">
                      {dayLabel}
                    </span>
                  </div>
                )}

                <div
                  id={`dating-msg-${msg.id}`}
                  onPointerDown={(e) => handlePointerDown(e, msg, canReply)}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerEnd}
                  onPointerCancel={handlePointerEnd}
                  onContextMenu={(e) => {
                    if (msg._optimistic) return;
                    e.preventDefault();
                    openActionsMenu(msg.id);
                  }}
                  style={{ touchAction: "pan-y" }}
                  className={`group relative flex select-none items-end gap-1.5 ${
                    isMe ? "justify-end" : "justify-start"
                  }`}
                >
                  {swipeOffset > 6 && (
                    <div
                      aria-hidden="true"
                      style={{
                        opacity: Math.min(1, swipeOffset / 46),
                        transform: `scale(${0.75 + Math.min(1, swipeOffset / 46) * 0.25})`,
                      }}
                      className="pointer-events-none absolute left-1 top-1/2 z-0 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-rose-400/50 bg-rose-500/25 text-xs font-bold text-rose-200"
                    >
                      ↩
                    </div>
                  )}

                  {isMe && !msg._optimistic && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (menuOpen) setOpenMenuId(null);
                        else openActionsMenu(msg.id);
                      }}
                      aria-label="Message actions"
                      title="Message actions (or hold message)"
                      className={`flex h-7 w-7 shrink-0 items-center justify-center self-center rounded-full text-slate-400 transition hover:bg-white/[0.08] hover:text-white ${
                        menuOpen
                          ? "bg-white/[0.08] text-white opacity-100"
                          : "opacity-70 sm:opacity-0 sm:group-hover:opacity-100"
                      }`}
                    >
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                        <circle cx="12" cy="5" r="1.7" />
                        <circle cx="12" cy="12" r="1.7" />
                        <circle cx="12" cy="19" r="1.7" />
                      </svg>
                    </button>
                  )}

                  <div
                    style={
                      swipeOffset > 0
                        ? { transform: `translateX(${swipeOffset}px)` }
                        : undefined
                    }
                    className={`max-w-[84%] rounded-2xl px-3.5 py-2 shadow-sm transition sm:max-w-[74%] ${
                      swipeOffset > 0 ? "transition-none" : ""
                    } ${highlightedMsgId === msg.id ? "ring-2 ring-rose-400" : ""} ${
                      isDeleted
                        ? "border border-white/[0.08] bg-forest-900/70 text-slate-400"
                        : isMe
                        ? "rounded-br-sm bg-gradient-to-r from-rose-500 to-pink-600 text-white"
                        : "rounded-bl-sm border border-white/[0.08] bg-forest-900 text-slate-100"
                    }`}
                  >
                    {!isDeleted && msg.reply_to_body && (
                      <button
                        type="button"
                        onClick={() => jumpToMessage(msg.reply_to_id)}
                        className={`mb-1.5 block w-full rounded-lg border-l-2 px-2.5 py-1.5 text-left text-[11px] transition ${
                          isMe
                            ? "border-white/80 bg-black/20 hover:bg-black/30"
                            : "border-rose-400 bg-white/[0.05] hover:bg-white/[0.08]"
                        }`}
                      >
                        <span
                          className={`block truncate font-semibold ${
                            isMe ? "text-rose-100" : "text-rose-300"
                          }`}
                        >
                          {msg.reply_to_sender || "Reply"}
                        </span>
                        <span
                          className={`block truncate ${
                            isMe ? "text-white/80" : "text-slate-300"
                          }`}
                        >
                          {msg.reply_to_body}
                        </span>
                      </button>
                    )}

                    {isDeleted ? (
                      <p className="text-[12px] italic text-slate-400">
                        {isMe ? "🚫 You deleted this message" : DELETED_TEXT}
                      </p>
                    ) : (
                      <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed">
                        {msg.body}
                      </p>
                    )}

                    <div
                      className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] ${
                        isDeleted
                          ? "text-slate-500"
                          : isMe
                          ? "text-white/75"
                          : "text-slate-400"
                      }`}
                    >
                      {!isDeleted && msg.edited_at && (
                        <span className="italic opacity-85">Edited</span>
                      )}
                      <span>
                        {msg._optimistic ? "Sending…" : formatTime(msg.created_at)}
                      </span>
                      {isMe && !isDeleted && !msg._optimistic && (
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

                  {!isMe && !msg._optimistic && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (menuOpen) setOpenMenuId(null);
                        else openActionsMenu(msg.id);
                      }}
                      aria-label="Message actions"
                      title="Message actions (or hold message)"
                      className={`flex h-7 w-7 shrink-0 items-center justify-center self-center rounded-full text-slate-400 transition hover:bg-white/[0.08] hover:text-white ${
                        menuOpen
                          ? "bg-white/[0.08] text-white opacity-100"
                          : "opacity-70 sm:opacity-0 sm:group-hover:opacity-100"
                      }`}
                    >
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                        <circle cx="12" cy="5" r="1.7" />
                        <circle cx="12" cy="12" r="1.7" />
                        <circle cx="12" cy="19" r="1.7" />
                      </svg>
                    </button>
                  )}

                  {/* Action Dropdown anchored cleanly to row edge */}
                  {menuOpen && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className={`pop-in absolute ${menuPosClass} ${
                        isMe ? "right-2" : "left-2"
                      } z-30 w-44 rounded-xl border border-white/[0.14] bg-[#0b140c] p-1 text-xs shadow-2xl`}
                    >
                      {!isDeleted && (
                        <button
                          type="button"
                          onClick={() => handleStartReply(msg)}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-slate-200 hover:bg-white/[0.07]"
                        >
                          <span>↩</span>
                          <span>Reply</span>
                        </button>
                      )}
                      {!isDeleted && (
                        <button
                          type="button"
                          onClick={() => handleCopy(msg)}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-slate-200 hover:bg-white/[0.07]"
                        >
                          <span>⧉</span>
                          <span>Copy</span>
                        </button>
                      )}
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleStartEdit(msg)}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-slate-200 hover:bg-white/[0.07]"
                        >
                          <span>✎</span>
                          <span>Edit message</span>
                        </button>
                      )}
                      {isMe && !isDeleted && (
                        <button
                          type="button"
                          onClick={() => handleDeleteForEveryone(msg)}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-rose-300 hover:bg-rose-500/15"
                        >
                          <span>🗑</span>
                          <span>Delete for everyone</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteForMe(msg)}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-slate-300 hover:bg-white/[0.07]"
                      >
                        <span>✕</span>
                        <span>Delete for me</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {/* Reply / Edit Banner */}
      {(replyingTo || editingMsg) && (
        <div className="flex shrink-0 items-center justify-between gap-2.5 border-t border-white/[0.08] bg-forest-900/95 px-3.5 py-2 text-xs">
          <div className="min-w-0 flex-1 border-l-2 border-rose-400 pl-2.5">
            <p className="text-[11px] font-semibold text-rose-300">
              {editingMsg ? "Editing message" : `Replying to ${replyingTo.sender}`}
            </p>
            <p className="truncate text-[11px] text-slate-300">
              {editingMsg ? editingMsg.body : replyingTo.body}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (editingMsg) {
                setEditingMsg(null);
                setDraft("");
              } else {
                setReplyingTo(null);
              }
            }}
            aria-label={editingMsg ? "Cancel editing" : "Cancel reply"}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-white/[0.08] hover:text-white"
          >
            <CloseIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Quick Emojis */}
      {showEmojis && (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-t border-white/[0.08] bg-forest-900/95 px-3 py-2">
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

      {/* Composer (fixed at bottom) */}
      <form
        onSubmit={handleSend}
        className="flex shrink-0 items-end gap-2 border-t border-white/[0.08] bg-forest-900/95 px-3 py-2.5"
        style={{ paddingBottom: "max(0.625rem, env(safe-area-inset-bottom))" }}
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
          me={me}
          currentUserId={userId}
          isMatched
          canLike={false}
          onClose={() => setViewingPeer(false)}
          onBlocked={(blockedId) => onUnmatched?.(blockedId)}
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

  const newMatches = chats.filter((c) => !c.lastMessage);
  const activeThreads = chats.filter((c) => Boolean(c.lastMessage));

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      {newMatches.length > 0 && (
        <div className="surface-panel p-4">
          <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-rose-300">
            New Matches ({newMatches.length})
          </p>
          <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
            {newMatches.map((m) => (
              <button
                key={m.user_id}
                type="button"
                onClick={() => onOpenChat?.(m)}
                className="flex w-16 shrink-0 flex-col items-center gap-1.5 text-center transition hover:opacity-90"
              >
                <div className="relative h-14 w-14 overflow-hidden rounded-full border-2 border-rose-400 p-0.5">
                  {m.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={m.photo_url}
                      alt={m.display_name}
                      className="h-full w-full rounded-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center rounded-full bg-rose-500/20 text-xs font-bold text-rose-200">
                      {initials(m.display_name)}
                    </div>
                  )}
                </div>
                <span className="w-full truncate text-[11px] font-medium text-white">
                  {m.display_name}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="surface-panel overflow-hidden">
        <div className="border-b border-white/[0.08] px-4 py-3">
          <p className="text-xs font-semibold text-white">Private Dating Messages</p>
          <p className="text-[11px] text-slate-400">
            Separate from your MOUAU Connect business messages
          </p>
        </div>
        {activeThreads.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-slate-400">
            Tap any new match above to break the ice!
          </p>
        ) : (
          <ul className="divide-y divide-white/[0.05]">
            {activeThreads.map((chat) => {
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
                          {formatTime(chat.lastMessage?.created_at)}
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
                          {`${lastIsMe ? "You: " : ""}${chat.lastMessage.body}`}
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
        )}
      </div>
    </div>
  );
}
