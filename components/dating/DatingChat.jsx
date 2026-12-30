"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { usePresence } from "@/components/auth/PresenceProvider";
import { useCall } from "@/components/calls/CallProvider";
import { EnablePushBanner } from "@/components/chat/EnablePushBanner";
import { useVoiceRecorder } from "@/components/chat/useVoiceRecorder";
import { ATTACHMENT_LABELS } from "@/components/chat/MessageAttachment";
import { DatingChatHeader } from "@/components/dating/DatingChatHeader";
import { DatingChatMessageList } from "@/components/dating/DatingChatMessageList";
import { DatingChatInputBar } from "@/components/dating/DatingChatInputBar";
import {
  DatingChatMediaModals,
  DatingPendingPhotoTray,
} from "@/components/dating/DatingChatMediaModals";
import { uploadChatMedia } from "@/lib/data/chatMediaClient";
import {
  blockDatingUser,
  deleteDatingMessageForEveryone,
  deleteDatingMessageForMe,
  editDatingMessage,
  fetchBlockedDatingUserIds,
  fetchDatingChatsSummary,
  fetchDatingMessages,
  markDatingMessagesRead,
  markDatingViewOnceOpened,
  reportDatingUser,
  sendDatingMessage,
  unblockDatingUser,
  unmatchDatingUser,
} from "@/lib/data/datingClient";
import { initials } from "@/lib/utils/format";
import { useMobileChatViewport } from "@/lib/hooks/useMobileChatViewport";
import { reactToMessage } from "@/lib/data/socialClient";
import { applyReactionToggle, normalizeReactionsMap } from "@/components/chat/MessageReactionBar";
import { MessageSquareIcon } from "@/components/ui/Icons";

const DELETED_TEXT = "🚫 This message was deleted";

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
  const [reportOpen, setReportOpen] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [pendingPhoto, setPendingPhoto] = useState(null); // { file, previewUrl, viewOnce }
  const recorder = useVoiceRecorder();
  const { startCall, phase: callPhase } = useCall();
  const { onlineUserIds } = usePresence();
  const isPeerOnline = Boolean(peer?.user_id && onlineUserIds.has(peer.user_id));

  const handleDatingCall = (video) => {
    if (!peer?.user_id) return;
    if (callPhase !== "idle") {
      showToast?.("You are already in a call.");
      return;
    }
    startCall(
      {
        id: peer.user_id,
        name: peer.display_name,
        username: peer.username || "",
        avatar_url: peer.photo_url || null,
        source: "dating",
      },
      video
    );
  };

  // Reply, edit, delete, copy & gesture state
  const [replyingTo, setReplyingTo] = useState(null); // { id, sender, body }
  const [editingMsg, setEditingMsg] = useState(null);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState(null);
  const [hiddenMsgIds, setHiddenMsgIds] = useState(() => new Set());
  const [selectedMsgIds, setSelectedMsgIds] = useState(() => new Set());
  const [swipeState, setSwipeState] = useState({ id: null, offset: 0 });

  const [showScrollDown, setShowScrollDown] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);
  const typingChannelRef = useRef(null);
  const typingTimerRef = useRef(null);
  const lastTypingSentRef = useRef(0);
  const endRef = useRef(null);
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);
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

  const { style: mobileChatStyle, syncViewport: syncMobileChatViewport } =
    useMobileChatViewport(true, 640);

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
      let cachedMap = {};
      try {
        cachedMap = JSON.parse(window.localStorage.getItem(`mouau_dating_reactions_${userId}`) || "{}");
      } catch {}
      setMessages(
        rows.map((m) =>
          cachedMap[m.id] && (!m.reactions || Object.keys(m.reactions).length === 0)
            ? { ...m, reactions: cachedMap[m.id] }
            : m
        )
      );
      setLoading(false);
      await markDatingMessagesRead(userId, peer.user_id);
      onMessagesRead?.();
    };

    load();
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      load();
    }, 1800);

    const handleWake = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        load();
      }
    };
    window.addEventListener("focus", handleWake);
    document.addEventListener("visibilitychange", handleWake);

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
      window.removeEventListener("focus", handleWake);
      document.removeEventListener("visibilitychange", handleWake);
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

  /* ---------- Voice notes, camera & photo/file attachments ---------- */
  const sendAttachment = async ({
    blob,
    name,
    kind,
    duration = null,
    viewOnce = false,
    caption = "",
    fallbackExt,
  }) => {
    if (!userId || !peer?.user_id || !blob) return;

    const defaultLabel =
      kind === "file"
        ? `📎 ${name}`
        : kind === "image" && viewOnce
        ? ATTACHMENT_LABELS.view_once_image
        : ATTACHMENT_LABELS[kind] || "Attachment";
    const label = caption.trim() || defaultLabel;

    setUploading(true);
    setShowEmojis(false);
    const activeReply = replyingTo;
    const tempId = `opt-${Date.now()}`;
    const localUrl = URL.createObjectURL(blob);

    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        sender_id: userId,
        recipient_id: peer.user_id,
        body: label,
        reply_to_id: activeReply?.id || null,
        reply_to_sender: activeReply?.sender || null,
        reply_to_body: activeReply?.body || null,
        attachment_url: localUrl,
        attachment_type: kind,
        attachment_name: name,
        attachment_duration: duration,
        is_view_once: Boolean(viewOnce),
        view_once_opened: false,
        is_read: false,
        created_at: new Date().toISOString(),
        _optimistic: true,
      },
    ]);
    setReplyingTo(null);

    const { url, error: upErr } = await uploadChatMedia(userId, blob, {
      name,
      fallbackExt,
    });
    if (upErr) {
      URL.revokeObjectURL(localUrl);
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setUploading(false);
      showToast?.(upErr);
      return;
    }

    const { message, error } = await sendDatingMessage(
      userId,
      peer.user_id,
      label,
      activeReply,
      { url, type: kind, name, duration, viewOnce }
    );
    URL.revokeObjectURL(localUrl);
    setUploading(false);

    if (error) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      if (activeReply) setReplyingTo(activeReply);
      showToast?.(
        /attachment_|is_view_once/i.test(error)
          ? "Run SQL migration 022 in Supabase to send voice notes & photos in Dating Chat."
          : error
      );
      return;
    }

    setMessages((prev) => prev.map((m) => (m.id === tempId ? message : m)));
  };

  const handleSendCameraItems = async (items, captionText) => {
    await Promise.all(
      items.map((it, i) =>
        sendAttachment({
          blob: it.file,
          name: it.file.name || (it.kind === "video" ? "video.mp4" : "photo.jpg"),
          kind: it.kind === "video" ? "video" : "image",
          duration: it.duration || null,
          viewOnce: Boolean(it.viewOnce),
          caption: i === 0 ? captionText : "",
          fallbackExt: it.kind === "video" ? "mp4" : "jpg",
        })
      )
    );
  };

  const handlePickedFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.type.startsWith("image/")) {
      setPendingPhoto({
        file,
        previewUrl: URL.createObjectURL(file),
        viewOnce: false,
      });
      return;
    }
    const isVideo = file.type.startsWith("video/");
    sendAttachment({
      blob: file,
      name: file.name || (isVideo ? "video.mp4" : "file"),
      kind: isVideo ? "video" : "file",
      fallbackExt: isVideo ? "mp4" : "bin",
    });
  };

  const handleSendPendingPhoto = async () => {
    if (!pendingPhoto) return;
    const { file, previewUrl, viewOnce } = pendingPhoto;
    const caption = draft;
    setPendingPhoto(null);
    setDraft("");
    URL.revokeObjectURL(previewUrl);
    await sendAttachment({
      blob: file,
      name: file.name || "photo.jpg",
      kind: "image",
      viewOnce,
      caption,
      fallbackExt: "jpg",
    });
  };

  const handleViewOnceOpened = async (msg) => {
    if (!userId || !msg?.id) return;
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msg.id ? { ...m, view_once_opened: true, is_read: true } : m
      )
    );
    await markDatingViewOnceOpened(msg.id, userId);
  };

  const handleMicToggle = async () => {
    if (recorder.recording) {
      const result = await recorder.stop();
      if (result) {
        await sendAttachment({
          blob: result.blob,
          name: `voice-note.${result.ext}`,
          kind: "audio",
          duration: result.duration,
          fallbackExt: result.ext,
        });
      } else {
        showToast?.("Voice note was too short.");
      }
      return;
    }
    const started = await recorder.start();
    if (!started && recorder.error) showToast?.(recorder.error);
  };

  const handleStartReply = (msg) => {
    const isMe = msg.sender_id === userId;
    setEditingMsg(null);
    setOpenMenuId(null);
    const previewBody = msg.attachment_url
      ? msg.is_view_once
        ? "① Photo (View once)"
        : msg.attachment_type === "image"
        ? "📷 Photo"
        : msg.attachment_type === "video"
        ? "🎬 Video"
        : msg.attachment_type === "audio"
        ? "🎤 Voice note"
        : `📎 ${msg.attachment_name || "Attachment"}`
      : String(msg.body || "").slice(0, 120);
    setReplyingTo({
      id: msg.id,
      sender: isMe ? "You" : peer.display_name || "Match",
      body: previewBody,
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

  const handleToggleReaction = async (msg, emoji) => {
    if (!userId || !msg?.id || msg._optimistic) return;
    const prevReactions = normalizeReactionsMap(msg.reactions);
    const optimisticReactions = applyReactionToggle(prevReactions, userId, emoji);

    setMessages((prev) =>
      prev.map((m) =>
        m.id === msg.id ? { ...m, reactions: optimisticReactions } : m
      )
    );
    try {
      const key = `mouau_dating_reactions_${userId}`;
      const cur = JSON.parse(window.localStorage.getItem(key) || "{}");
      cur[msg.id] = optimisticReactions;
      window.localStorage.setItem(key, JSON.stringify(cur));
    } catch {}

    if (typingChannelRef.current && peer?.user_id) {
      typingChannelRef.current.send({
        type: "broadcast",
        event: "reaction",
        payload: {
          messageId: msg.id,
          reactions: optimisticReactions,
          from: userId,
          to: peer.user_id,
        },
      });
    }

    const { reactions: saved, error } = await reactToMessage({
      messageId: msg.id,
      userId,
      emoji,
      currentReactions: prevReactions,
      table: "dating_messages",
    });

    if (error) {
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, reactions: prevReactions } : m))
      );
      showToast?.(error);
      return;
    }

    if (saved) {
      const cleanSaved = normalizeReactionsMap(saved);
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, reactions: cleanSaved } : m))
      );
    }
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

  useEffect(() => {
    let active = true;
    if (!userId || !peer?.user_id) return;
    fetchBlockedDatingUserIds(userId).then((ids) => {
      if (active) setIsBlocked((ids || []).includes(peer.user_id));
    });
    return () => {
      active = false;
    };
  }, [userId, peer?.user_id]);

  const handleBlock = async () => {
    setShowMenu(false);
    if (isBlocked) {
      const { error } = await unblockDatingUser(userId, peer.user_id);
      if (error) return showToast?.(error);
      setIsBlocked(false);
      showToast?.(`Unblocked ${peer.display_name}.`);
      return;
    }
    const { error } = await blockDatingUser(userId, peer.user_id);
    if (error) return showToast?.(error);
    setIsBlocked(true);
    showToast?.(`Blocked ${peer.display_name}. You can unblock anytime.`);
  };

  useEffect(() => {
    setSelectedMsgIds(new Set());
    setPeerTyping(false);
  }, [peer?.user_id]);

  useEffect(() => {
    if (!userId || !peer?.user_id) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const channel = supabase.channel("mouau:dating-typing", {
      config: { broadcast: { ack: false, self: false } },
    });
    typingChannelRef.current = channel;

    channel.on("broadcast", { event: "typing" }, ({ payload }) => {
      if (payload?.from !== peer.user_id || payload?.to !== userId) return;
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      if (payload?.typing) {
        setPeerTyping(true);
        typingTimerRef.current = setTimeout(() => setPeerTyping(false), 3500);
      } else {
        setPeerTyping(false);
      }
    });

    channel.on("broadcast", { event: "reaction" }, ({ payload }) => {
      const msgId = payload?.messageId;
      if (!msgId || payload?.from !== peer.user_id || payload?.to !== userId) return;
      const nextMap = normalizeReactionsMap(payload?.reactions);
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, reactions: nextMap } : m))
      );
      try {
        const key = `mouau_dating_reactions_${userId}`;
        const cur = JSON.parse(window.localStorage.getItem(key) || "{}");
        cur[msgId] = nextMap;
        window.localStorage.setItem(key, JSON.stringify(cur));
      } catch {}
    });

    channel.on("broadcast", { event: "dating_dm" }, ({ payload }) => {
      if (payload?.from !== peer.user_id || payload?.to !== userId) return;
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      setPeerTyping(false);
      if (payload?.message?.id) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === payload.message.id)) return prev;
          return [...prev, payload.message];
        });
        markDatingMessagesRead(userId, peer.user_id).then(() => {
          onMessagesRead?.();
        });
      }
    });

    channel.subscribe();
    return () => {
      typingChannelRef.current = null;
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      supabase.removeChannel(channel);
    };
  }, [userId, peer?.user_id]);

  const emitTyping = (isTyping) => {
    const channel = typingChannelRef.current;
    if (!channel || !userId || !peer?.user_id) return;
    const now = Date.now();
    if (isTyping && now - lastTypingSentRef.current < 1300) return;
    lastTypingSentRef.current = isTyping ? now : 0;
    channel.send({
      type: "broadcast",
      event: "typing",
      payload: { from: userId, to: peer.user_id, typing: Boolean(isTyping) },
    });
  };

  const selectionMode = selectedMsgIds.size > 0;
  const selectedMessages = useMemo(
    () => visibleMessages.filter((m) => selectedMsgIds.has(m.id)),
    [visibleMessages, selectedMsgIds]
  );

  const canBulkDeleteEveryone =
    selectedMessages.length > 0 &&
    selectedMessages.every(
      (m) => m.sender_id === userId && !m.is_deleted && m.body !== DELETED_TEXT
    );

  const toggleSelectMsg = (msgId) => {
    setSelectedMsgIds((prev) => {
      const next = new Set(prev);
      if (next.has(msgId)) next.delete(msgId);
      else next.add(msgId);
      return next;
    });
  };

  const handleBulkDeleteForMe = async () => {
    if (!userId || selectedMessages.length === 0) return;
    const targets = [...selectedMessages];
    const ids = targets.map((m) => m.id).filter(Boolean);
    setHiddenMsgIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.add(id));
      try {
        window.localStorage.setItem(
          `mouau_hidden_dating_msgs_${userId}`,
          JSON.stringify(Array.from(next))
        );
      } catch {}
      return next;
    });
    setSelectedMsgIds(new Set());
    await Promise.allSettled(
      targets.map((m) =>
        deleteDatingMessageForMe(m.id, userId, m.sender_id === userId)
      )
    );
    showToast?.(`Deleted ${targets.length} message${targets.length > 1 ? "s" : ""} for you`);
  };

  const handleBulkDeleteForEveryone = async () => {
    if (!userId || selectedMessages.length === 0) return;
    const targets = [...selectedMessages];
    setSelectedMsgIds(new Set());
    const results = await Promise.allSettled(
      targets.map((m) => deleteDatingMessageForEveryone(m.id, userId))
    );
    const updatedIds = new Set();
    results.forEach((res, idx) => {
      if (res.status === "fulfilled" && !res.value?.error) {
        updatedIds.add(targets[idx].id);
      }
    });
    if (updatedIds.size > 0) {
      setMessages((prev) =>
        prev.map((m) =>
          updatedIds.has(m.id)
            ? {
                ...m,
                body: DELETED_TEXT,
                is_deleted: true,
                attachment_url: null,
                attachment_type: null,
                attachment_name: null,
              }
            : m
        )
      );
      showToast?.(
        `Deleted ${updatedIds.size} message${updatedIds.size > 1 ? "s" : ""} for everyone`
      );
    } else {
      showToast?.("Could not delete selected messages for everyone.");
    }
  };

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("mouau-chat-state-change"));
      }
    };
  }, []);

  return (
    <div
      data-ad-block-interrupt="true"
      style={mobileChatStyle}
      className="fixed inset-x-0 bottom-0 top-0 z-[60] flex flex-col overflow-hidden bg-forest-950 sm:static sm:inset-auto sm:z-auto sm:mx-auto sm:h-[calc(100dvh-10rem)] sm:min-h-[540px] sm:max-h-[820px] sm:w-full sm:max-w-5xl sm:rounded-2xl sm:border sm:border-rose-400/20 sm:shadow-2xl"
    >
      <DatingChatHeader
        selectionMode={selectionMode}
        selectedCount={selectedMsgIds.size}
        canBulkDeleteEveryone={canBulkDeleteEveryone}
        onClearSelection={() => setSelectedMsgIds(new Set())}
        onBulkDeleteEveryone={handleBulkDeleteForEveryone}
        onBulkDeleteForMe={handleBulkDeleteForMe}
        peer={peer}
        isPeerOnline={isPeerOnline}
        isBlocked={isBlocked}
        showMenu={showMenu}
        onToggleMenu={() => setShowMenu((v) => !v)}
        onCloseMenu={() => setShowMenu(false)}
        onBack={onBack}
        onViewPeer={() => setViewingPeer(true)}
        onCall={handleDatingCall}
        onUnmatch={handleUnmatch}
        canReport={visibleMessages.length > 0}
        onOpenReport={() => setReportOpen(true)}
        onToggleBlock={handleBlock}
      />

      <EnablePushBanner className="mx-3 mt-2 shrink-0 sm:mx-5" />

      <DatingChatMessageList
        loading={loading}
        visibleMessages={visibleMessages}
        userId={userId}
        peer={peer}
        icebreakers={icebreakers}
        sendText={sendText}
        selectionMode={selectionMode}
        selectedMsgIds={selectedMsgIds}
        toggleSelectMsg={toggleSelectMsg}
        openMenuId={openMenuId}
        setOpenMenuId={setOpenMenuId}
        openActionsMenu={openActionsMenu}
        swipeState={swipeState}
        highlightedMsgId={highlightedMsgId}
        jumpToMessage={jumpToMessage}
        handlePointerDown={handlePointerDown}
        handlePointerMove={handlePointerMove}
        handlePointerEnd={handlePointerEnd}
        handleViewOnceOpened={handleViewOnceOpened}
        handleDatingCall={handleDatingCall}
        handleStartReply={handleStartReply}
        handleCopy={handleCopy}
        handleStartEdit={handleStartEdit}
        handleDeleteForEveryone={handleDeleteForEveryone}
        handleDeleteForMe={handleDeleteForMe}
        handleToggleReaction={handleToggleReaction}
        peerTyping={peerTyping}
        endRef={endRef}
        showScrollDown={showScrollDown}
        setShowScrollDown={setShowScrollDown}
      />

      <DatingPendingPhotoTray
        pendingPhoto={pendingPhoto}
        uploading={uploading}
        onToggleViewOnce={() =>
          setPendingPhoto((p) => (p ? { ...p, viewOnce: !p.viewOnce } : null))
        }
        onCancel={() => {
          URL.revokeObjectURL(pendingPhoto.previewUrl);
          setPendingPhoto(null);
        }}
        onSend={handleSendPendingPhoto}
      />

      <DatingChatInputBar
        replyingTo={replyingTo}
        editingMsg={editingMsg}
        onCancelReplyOrEdit={() => {
          if (editingMsg) {
            setEditingMsg(null);
            setDraft("");
          } else {
            setReplyingTo(null);
          }
        }}
        showEmojis={showEmojis}
        onToggleEmojis={() => setShowEmojis((v) => !v)}
        onPickEmoji={(em) => {
          setDraft((d) => d + em);
          inputRef.current?.focus();
        }}
        isBlocked={isBlocked}
        peerName={peer.display_name}
        onUnblock={handleBlock}
        onSubmit={handleSend}
        fileInputRef={fileInputRef}
        onPickedFile={handlePickedFile}
        recorder={recorder}
        draft={draft}
        onChangeDraft={(val) => {
          setDraft(val);
          emitTyping(val.trim().length > 0);
        }}
        onFocusInput={() => {
          syncMobileChatViewport();
          setTimeout(() => {
            syncMobileChatViewport();
            endRef.current?.scrollIntoView({ behavior: "auto" });
          }, 180);
        }}
        onKeyDown={handleKeyDown}
        pendingPhoto={pendingPhoto}
        uploading={uploading}
        sending={sending}
        onOpenCamera={() => setCameraOpen(true)}
        onMicToggle={handleMicToggle}
        inputRef={inputRef}
      />

      <DatingChatMediaModals
        cameraOpen={cameraOpen}
        onCloseCamera={() => setCameraOpen(false)}
        onSendCameraItems={handleSendCameraItems}
        viewingPeer={viewingPeer}
        peer={peer}
        me={me}
        userId={userId}
        onClosePeer={() => setViewingPeer(false)}
        onBlocked={() => setIsBlocked(true)}
        showToast={showToast}
        canReport={visibleMessages.length > 0}
        reportOpen={reportOpen}
        onCloseReport={() => setReportOpen(false)}
        onSubmitReport={async ({ formattedReason }) => {
          const { error } = await reportDatingUser(
            userId,
            peer.user_id,
            formattedReason
          );
          if (error) {
            showToast?.(error);
            return { error };
          }
          await unmatchDatingUser(userId, peer.user_id);
          setReportOpen(false);
          showToast?.("Report submitted. User removed from your dating account.");
          onUnmatched?.(peer.user_id);
          return {};
        }}
      />
    </div>
  );
}

/* --------------------- Dating Chats Inbox (Chat Tab) --------------------- */
export function DatingChatsInbox({ userId, refreshKey, onOpenChat }) {
  const [chats, setChats] = useState(null);
  const { onlineUserIds } = usePresence();
  const [typingPeers, setTypingPeers] = useState(() => new Set());
  const typingTimersRef = useRef(new Map());

  useEffect(() => {
    let active = true;
    const refreshChats = () => {
      fetchDatingChatsSummary(userId).then((rows) => {
        if (active) setChats(rows);
      });
    };
    refreshChats();

    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      refreshChats();
    }, 2500);

    const handleWake = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        refreshChats();
      }
    };
    window.addEventListener("focus", handleWake);
    document.addEventListener("visibilitychange", handleWake);

    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", handleWake);
      document.removeEventListener("visibilitychange", handleWake);
    };
  }, [userId, refreshKey]);

  useEffect(() => {
    if (!userId) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const refreshChats = () => {
      fetchDatingChatsSummary(userId).then((rows) => {
        setChats(rows);
      });
    };

    const channel = supabase.channel("mouau:dating-typing", {
      config: { broadcast: { ack: false, self: false } },
    });

    channel.on("broadcast", { event: "dating_dm" }, ({ payload }) => {
      if (payload?.to !== userId && payload?.from !== userId) return;
      const fromId = payload?.from;
      if (fromId) {
        const existingTimer = typingTimersRef.current.get(fromId);
        if (existingTimer) clearTimeout(existingTimer);
        typingTimersRef.current.delete(fromId);
        setTypingPeers((prev) => {
          if (!prev.has(fromId)) return prev;
          const next = new Set(prev);
          next.delete(fromId);
          return next;
        });
      }
      refreshChats();
    });

    channel.on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "dating_messages",
        filter: `recipient_id=eq.${userId}`,
      },
      refreshChats
    );

    channel.on("broadcast", { event: "typing" }, ({ payload }) => {
      const fromId = payload?.from;
      if (!fromId || payload?.to !== userId) return;

      const existingTimer = typingTimersRef.current.get(fromId);
      if (existingTimer) clearTimeout(existingTimer);

      if (payload?.typing) {
        setTypingPeers((prev) => {
          const next = new Set(prev);
          next.add(fromId);
          return next;
        });
        const timer = setTimeout(() => {
          typingTimersRef.current.delete(fromId);
          setTypingPeers((prev) => {
            if (!prev.has(fromId)) return prev;
            const next = new Set(prev);
            next.delete(fromId);
            return next;
          });
        }, 3500);
        typingTimersRef.current.set(fromId, timer);
      } else {
        typingTimersRef.current.delete(fromId);
        setTypingPeers((prev) => {
          if (!prev.has(fromId)) return prev;
          const next = new Set(prev);
          next.delete(fromId);
          return next;
        });
      }
    });

    channel.subscribe();
    return () => {
      typingTimersRef.current.forEach((t) => clearTimeout(t));
      typingTimersRef.current.clear();
      supabase.removeChannel(channel);
    };
  }, [userId]);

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
                    <div className="relative shrink-0">
                      {chat.photo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={chat.photo_url}
                          alt={chat.display_name}
                          className="h-12 w-12 rounded-full border border-rose-400/30 object-cover"
                        />
                      ) : (
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/20 text-xs font-bold text-rose-200">
                          {initials(chat.display_name)}
                        </div>
                      )}
                      {onlineUserIds.has(chat.user_id) && (
                        <span
                          aria-label="Online"
                          title="Online now"
                          className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-pink-500 ring-2 ring-forest-950"
                        />
                      )}
                    </div>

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
                        {typingPeers.has(chat.user_id) ? (
                          <span
                            className="inline-flex items-center gap-1 py-0.5"
                            aria-label="Typing"
                          >
                            <span
                              style={{ animationDelay: "0ms" }}
                              className="typing-dot h-2 w-2 rounded-full bg-pink-400"
                            />
                            <span
                              style={{ animationDelay: "160ms" }}
                              className="typing-dot h-2 w-2 rounded-full bg-pink-400"
                            />
                            <span
                              style={{ animationDelay: "320ms" }}
                              className="typing-dot h-2 w-2 rounded-full bg-pink-400"
                            />
                          </span>
                        ) : (
                          <p
                            className={`truncate text-xs ${
                              chat.unreadCount > 0
                                ? "font-medium text-white"
                                : "text-slate-400"
                            }`}
                          >
                            {`${lastIsMe ? "You: " : ""}${
                              chat.lastMessage.is_view_once
                                ? "① Photo (View once)"
                                : chat.lastMessage.body
                            }`}
                          </p>
                        )}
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
