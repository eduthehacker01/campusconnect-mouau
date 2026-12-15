"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { usePresence } from "@/components/auth/PresenceProvider";
import { useCall } from "@/components/calls/CallProvider";
import { EnablePushBanner } from "@/components/chat/EnablePushBanner";
import { useVoiceRecorder } from "@/components/chat/useVoiceRecorder";
import {
  ATTACHMENT_LABELS,
  MessageAttachment,
  isPlaceholderBody,
} from "@/components/chat/MessageAttachment";
import dynamic from "next/dynamic";
const ChatCameraModal = dynamic(
  () => import("@/components/chat/ChatCameraModal").then((m) => m.ChatCameraModal),
  { ssr: false }
);
const ReportUserModal = dynamic(
  () => import("@/components/ui/ReportUserModal").then((m) => m.ReportUserModal),
  { ssr: false }
);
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
const DatingProfileModal = dynamic(
  () => import("@/components/dating/DatingProfileModal").then((m) => m.DatingProfileModal),
  { ssr: false }
);
import { initials } from "@/lib/utils/format";
import { useMobileChatViewport } from "@/lib/hooks/useMobileChatViewport";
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

  return (
    <div
      style={mobileChatStyle}
      className="fixed inset-x-0 bottom-0 top-0 z-[60] flex flex-col overflow-hidden bg-forest-950 sm:static sm:inset-auto sm:z-auto sm:mx-auto sm:h-[calc(100dvh-10rem)] sm:min-h-[540px] sm:max-h-[820px] sm:w-full sm:max-w-5xl sm:rounded-2xl sm:border sm:border-rose-400/20 sm:shadow-2xl"
    >
      {/* Dating Chat Header (or Bulk Selection Bar) */}
      {selectionMode ? (
        <div className="relative flex shrink-0 items-center justify-between gap-2 border-b border-rose-400/30 bg-gradient-to-r from-forest-900 via-forest-900 to-rose-950/40 px-3.5 py-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSelectedMsgIds(new Set())}
              aria-label="Cancel selection"
              className="flex h-8 w-8 items-center justify-center rounded-full text-slate-300 hover:bg-white/[0.08] hover:text-white"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
            <span className="text-sm font-semibold text-white">
              {selectedMsgIds.size} selected
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {canBulkDeleteEveryone && (
              <button
                type="button"
                onClick={handleBulkDeleteForEveryone}
                className="rounded-xl bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-300 ring-1 ring-inset ring-rose-500/35 hover:bg-rose-500/25"
              >
                Delete all
              </button>
            )}
            <button
              type="button"
              onClick={handleBulkDeleteForMe}
              className="rounded-xl bg-white/[0.08] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/[0.14]"
            >
              Delete for me
            </button>
          </div>
        </div>
      ) : (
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
            <div className="relative shrink-0">
              {peer.photo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={peer.photo_url}
                  alt={peer.display_name}
                  className="h-10 w-10 rounded-full border border-rose-400/40 object-cover"
                />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-500/20 text-xs font-bold text-rose-200">
                  {initials(peer.display_name)}
                </div>
              )}
              {isPeerOnline && (
                <span
                  aria-label="Online"
                  title="Online now"
                  className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-pink-500 ring-2 ring-forest-950"
                />
              )}
            </div>

            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">
                {peer.display_name}
                {peer.age ? `, ${peer.age}` : ""}
              </p>
              <p className="inline-flex items-center gap-1 text-[11px] text-rose-300">
                <HeartIcon className="h-3 w-3" />
                <span>Tap to view profile</span>
                {isPeerOnline && (
                  <span className="font-semibold text-pink-400">· Online</span>
                )}
              </p>
            </div>
          </button>
        </div>

        {/* Voice Call, Video Call & Safety Menu */}
        <div className="flex shrink-0 items-center gap-1">
          {!isBlocked && (
            <>
              <button
                type="button"
                onClick={() => handleDatingCall(false)}
                aria-label="Voice call"
                title="Voice call"
                className="flex h-9 w-9 items-center justify-center rounded-full text-slate-300 transition hover:bg-white/[0.08] hover:text-rose-300"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => handleDatingCall(true)}
                aria-label="Video call"
                title="Video call"
                className="flex h-9 w-9 items-center justify-center rounded-full text-slate-300 transition hover:bg-white/[0.08] hover:text-rose-300"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polygon points="23 7 16 12 23 17 23 7" />
                  <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                </svg>
              </button>
            </>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowMenu((v) => !v)}
              aria-label="Chat options"
              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-300 transition hover:bg-white/[0.08] hover:text-white"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                <circle cx="12" cy="5" r="1.7" />
                <circle cx="12" cy="12" r="1.7" />
                <circle cx="12" cy="19" r="1.7" />
              </svg>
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
                  onClick={() => {
                    setShowMenu(false);
                    setReportOpen(true);
                  }}
                  className="block w-full px-3.5 py-2 text-left text-xs text-amber-300 hover:bg-amber-500/10"
                >
                  Report user
                </button>
                <button
                  type="button"
                  onClick={handleBlock}
                  className={`block w-full px-3.5 py-2 text-left text-xs ${
                    isBlocked
                      ? "text-rose-300 hover:bg-rose-500/10"
                      : "text-rose-300 hover:bg-rose-500/10"
                  }`}
                >
                  {isBlocked ? "Unblock user" : "Block user"}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {/* Messages Thread (only this section scrolls) */}
      <EnablePushBanner className="mx-3 mt-2 shrink-0 sm:mx-5" />
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          onScroll={(e) => {
            const el = e.currentTarget;
            const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
            setShowScrollDown(dist > 160);
          }}
          className="flex-1 space-y-2.5 overflow-y-auto overflow-x-hidden overscroll-contain px-3 py-4 sm:px-5"
        >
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
                  onClick={(e) => {
                    if (selectionMode && !msg._optimistic) {
                      e.stopPropagation();
                      toggleSelectMsg(msg.id);
                    }
                  }}
                  onPointerDown={(e) => {
                    if (selectionMode) return;
                    handlePointerDown(e, msg, canReply);
                  }}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerEnd}
                  onPointerCancel={handlePointerEnd}
                  onContextMenu={(e) => {
                    if (msg._optimistic || selectionMode) return;
                    e.preventDefault();
                    openActionsMenu(msg.id);
                  }}
                  style={{ touchAction: "pan-y" }}
                  className={`group relative flex select-none items-end gap-1.5 rounded-xl transition ${
                    selectionMode ? "cursor-pointer px-1.5 py-1" : ""
                  } ${
                    selectedMsgIds.has(msg.id)
                      ? "bg-rose-500/20 ring-1 ring-rose-400/40"
                      : ""
                  } ${isMe ? "justify-end" : "justify-start"}`}
                >
                  {selectionMode && !msg._optimistic && (
                    <span
                      className={`mr-1 flex h-5 w-5 shrink-0 items-center justify-center self-center rounded-full border text-[10px] font-bold transition ${
                        selectedMsgIds.has(msg.id)
                          ? "border-rose-400 bg-rose-500 text-white"
                          : "border-white/30 bg-black/20 text-transparent"
                      }`}
                    >
                      ✓
                    </span>
                  )}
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
                      <>
                        <MessageAttachment
                          msg={msg}
                          isMe={isMe}
                          onViewOnceOpened={handleViewOnceOpened}
                        />
                        {!isPlaceholderBody(msg) && (() => {
                          const missedMatch =
                            !msg.attachment_url &&
                            typeof msg.body === "string" &&
                            msg.body.match(/^📞\s*Missed\s+(voice|video)\s+call/i);
                          if (missedMatch) {
                            const isMissedVideo =
                              missedMatch[1].toLowerCase() === "video";
                            return (
                              <button
                                type="button"
                                onClick={() => handleDatingCall(isMissedVideo)}
                                className={`group flex w-full items-center gap-2.5 rounded-xl px-1 py-0.5 text-left transition active:scale-[0.98] ${
                                  isMe
                                    ? "hover:bg-white/10"
                                    : "hover:bg-white/[0.06]"
                                }`}
                                title={`Tap to call back (${
                                  isMissedVideo ? "video" : "voice"
                                })`}
                              >
                                <span
                                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                                    isMe
                                      ? "bg-white/20 text-white"
                                      : "bg-rose-500/20 text-rose-400"
                                  }`}
                                >
                                  {isMissedVideo ? (
                                    <svg
                                      viewBox="0 0 24 24"
                                      className="h-4 w-4"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="2"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    >
                                      <polygon points="23 7 16 12 23 17 23 7" />
                                      <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                                    </svg>
                                  ) : (
                                    <svg
                                      viewBox="0 0 24 24"
                                      className="h-4 w-4"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="2"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    >
                                      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                                    </svg>
                                  )}
                                </span>
                                <span className="min-w-0">
                                  <span className="block text-[13px] font-semibold leading-snug">
                                    Missed {isMissedVideo ? "video" : "voice"} call
                                  </span>
                                  <span
                                    className={`block text-[11px] ${
                                      isMe ? "text-white/80" : "text-slate-400"
                                    }`}
                                  >
                                    Tap to call back
                                  </span>
                                </span>
                              </button>
                            );
                          }
                          return (
                            <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[13px] leading-relaxed">
                              {msg.body}
                            </p>
                          );
                        })()}
                      </>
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
                      {!msg._optimistic && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            toggleSelectMsg(msg.id);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-slate-200 hover:bg-white/[0.07]"
                        >
                          <span>☑</span>
                          <span>Select</span>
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
        {peerTyping && (
          <div className="flex justify-start pt-1">
            <div className="inline-flex items-center gap-1 rounded-2xl rounded-bl-sm border border-white/[0.08] bg-forest-900 px-3.5 py-2.5 shadow-sm">
              <span style={{ animationDelay: "0ms" }} className="typing-dot h-2 w-2 rounded-full bg-pink-400" />
              <span style={{ animationDelay: "160ms" }} className="typing-dot h-2 w-2 rounded-full bg-pink-400" />
              <span style={{ animationDelay: "320ms" }} className="typing-dot h-2 w-2 rounded-full bg-pink-400" />
            </div>
          </div>
        )}
        <div ref={endRef} />
        </div>
        {showScrollDown && (
          <button
            type="button"
            onClick={() => endRef.current?.scrollIntoView({ behavior: "smooth" })}
            aria-label="Scroll to latest message"
            title="Scroll to latest message"
            className="absolute bottom-3 right-3.5 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-forest-900/95 text-slate-200 shadow-lg backdrop-blur transition hover:bg-forest-800 hover:text-white active:scale-95"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
        )}
      </div>

      {/* Pending Photo Preview Tray (supports View-Once ① toggle before sending) */}
      {pendingPhoto && (
        <div className="flex shrink-0 flex-wrap items-center gap-3 border-t border-white/[0.08] bg-forest-900/95 px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={pendingPhoto.previewUrl}
              alt="Selected photo preview"
              className="h-12 w-12 shrink-0 rounded-lg border border-white/15 object-cover"
            />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">
                {pendingPhoto.viewOnce ? "View once photo" : "Ready to send"}
              </p>
              <p className="truncate text-[11px] text-slate-400">
                {pendingPhoto.viewOnce
                  ? "Disappears after recipient opens it once"
                  : "Tap ① to make this a view-once photo"}
              </p>
            </div>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setPendingPhoto((p) => (p ? { ...p, viewOnce: !p.viewOnce } : null))
              }
              aria-label="Toggle view once"
              aria-pressed={pendingPhoto.viewOnce}
              title="Toggle View Once"
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition active:scale-95 ${
                pendingPhoto.viewOnce
                  ? "bg-rose-500 text-white ring-1 ring-rose-300"
                  : "border border-white/15 bg-white/[0.05] text-slate-200 hover:bg-white/[0.1]"
              }`}
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full border border-current text-[11px] font-bold">
                1
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                URL.revokeObjectURL(pendingPhoto.previewUrl);
                setPendingPhoto(null);
              }}
              className="rounded-lg px-2.5 py-1.5 text-xs text-slate-400 hover:bg-white/[0.06] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSendPendingPhoto}
              disabled={uploading}
              className="btn-love px-3.5 py-1.5 text-xs"
            >
              {uploading ? "Sending…" : "Send"}
            </button>
          </div>
        </div>
      )}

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

      {/* WhatsApp-style Composer with Emoji, Attach, Camera & Voice Note */}
      {isBlocked ? (
        <div
          className="flex shrink-0 items-center justify-between gap-3 border-t border-white/[0.08] bg-forest-900/95 px-4 py-3 text-xs"
          style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
        >
          <p className="text-slate-300">
            You blocked{" "}
            <span className="font-semibold text-white">{peer.display_name}</span>.
            Unblock to send messages or call.
          </p>
          <button
            type="button"
            onClick={handleBlock}
            className="shrink-0 rounded-xl border border-rose-500/40 bg-rose-600/20 px-3 py-1.5 font-semibold text-rose-200 transition hover:bg-rose-600/30"
          >
            Unblock
          </button>
        </div>
      ) : (
      <form
        onSubmit={handleSend}
        className="flex shrink-0 items-end gap-1.5 border-t border-white/[0.08] bg-forest-900/95 px-2.5 py-2.5 sm:gap-2 sm:px-3.5"
        style={{ paddingBottom: "max(0.625rem, env(safe-area-inset-bottom))" }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*,application/pdf,.doc,.docx,.txt,.zip"
          onChange={handlePickedFile}
          className="sr-only"
          tabIndex={-1}
        />

        <button
          type="button"
          onClick={() => setShowEmojis((v) => !v)}
          aria-label="Emoji"
          className={`flex h-10 w-9 shrink-0 items-center justify-center rounded-full transition ${
            showEmojis
              ? "bg-rose-500/20 text-rose-300"
              : "text-slate-400 hover:bg-white/[0.06] hover:text-white"
          }`}
        >
          😊
        </button>

        {recorder.recording && (
          <div className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5">
            <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-rose-500" />
            <span className="text-sm font-semibold tabular-nums text-white">
              {Math.floor(recorder.seconds / 60)}:
              {String(recorder.seconds % 60).padStart(2, "0")}
            </span>
            <span className="min-w-0 flex-1 truncate text-xs text-rose-200">
              Recording… tap red button to send
            </span>
            <button
              type="button"
              onClick={recorder.cancel}
              className="shrink-0 rounded-full px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              Cancel
            </button>
          </div>
        )}

        <div
          className={`${
            recorder.recording ? "hidden" : "flex"
          } min-w-0 flex-1 items-end rounded-2xl border border-white/[0.1] bg-forest-950 px-3 py-1.5 focus-within:border-rose-400`}
        >
          <textarea
            ref={inputRef}
            rows={1}
            maxLength={1500}
            value={draft}
            onChange={(e) => {
              const val = e.target.value;
              setDraft(val);
              emitTyping(val.trim().length > 0);
            }}
            onFocus={() => {
              syncMobileChatViewport();
              setTimeout(() => {
                syncMobileChatViewport();
                endRef.current?.scrollIntoView({ behavior: "auto" });
              }, 180);
            }}
            onKeyDown={handleKeyDown}
            placeholder={pendingPhoto ? "Add a caption…" : `Message ${peer.display_name}…`}
            className="max-h-24 min-h-[28px] flex-1 resize-none bg-transparent py-1 text-xs text-white placeholder-slate-400 focus:outline-none sm:text-sm"
          />
          <div className="ml-1 flex shrink-0 items-center gap-0.5 pb-0.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading || recorder.recording}
              aria-label="Attach photo, video or file"
              title="Attach photo, video or file"
              className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-white/[0.08] hover:text-white disabled:opacity-40"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              disabled={uploading || recorder.recording}
              aria-label="Camera or gallery"
              title="Camera or gallery"
              className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-white/[0.08] hover:text-white disabled:opacity-40"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
            </button>
          </div>
        </div>

        {draft.trim() ? (
          <button
            type="submit"
            disabled={sending || uploading}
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
        ) : (
          <button
            type="button"
            onClick={handleMicToggle}
            disabled={uploading}
            aria-label={recorder.recording ? "Stop and send voice note" : "Record voice note"}
            title={recorder.recording ? "Stop and send" : "Record voice note"}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white shadow-md transition active:scale-95 disabled:opacity-40 ${
              recorder.recording
                ? "animate-pulse bg-rose-600 hover:bg-rose-500"
                : "bg-gradient-to-r from-rose-500 to-pink-600 hover:brightness-110"
            }`}
          >
            {recorder.recording ? (
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5 translate-x-[1px]"
                fill="currentColor"
              >
                <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                <line x1="12" y1="19" x2="12" y2="23" />
                <line x1="8" y1="23" x2="16" y2="23" />
              </svg>
            )}
          </button>
        )}
      </form>
      )}

      {cameraOpen && (
        <ChatCameraModal
          onClose={() => setCameraOpen(false)}
          onSendItems={handleSendCameraItems}
        />
      )}

      {viewingPeer && (
        <DatingProfileModal
          person={peer}
          me={me}
          currentUserId={userId}
          isMatched
          canLike={false}
          onClose={() => setViewingPeer(false)}
          onBlocked={() => setIsBlocked(true)}
          showToast={showToast}
        />
      )}

      {reportOpen && (
        <ReportUserModal
          targetName={peer.display_name}
          onClose={() => setReportOpen(false)}
          onSubmit={async ({ formattedReason }) => {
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
      )}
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
    fetchDatingChatsSummary(userId).then((rows) => {
      if (active) setChats(rows);
    });
    return () => {
      active = false;
    };
  }, [userId, refreshKey]);

  useEffect(() => {
    if (!userId) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const channel = supabase.channel("mouau:dating-typing", {
      config: { broadcast: { ack: false, self: false } },
    });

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
