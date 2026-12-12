"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { MarketplaceBackButton } from "@/components/marketplace/MarketplaceBackButton";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { usePresence } from "@/components/auth/PresenceProvider";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  fetchDirectMessages,
  sendDirectMessage,
  editDirectMessage,
  deleteMessageForEveryone,
  deleteMessageForMe,
  markMessageRead,
  markViewOnceOpened,
  fetchPublicAvatarsByUsernames,
  fetchBlockedChatUsernames,
  blockChatUser,
  unblockChatUser,
  reportChatUser,
  searchPublicProfiles,
} from "@/lib/data/socialClient";
import { normalizeUsername, sanitizeNextUrl } from "@/lib/utils/auth";
import { initials } from "@/lib/utils/format";
import { useMobileChatViewport } from "@/lib/hooks/useMobileChatViewport";
import { useCall } from "@/components/calls/CallProvider";
import { useVoiceRecorder } from "@/components/chat/useVoiceRecorder";
import {
  ATTACHMENT_LABELS,
  MessageAttachment,
  isPlaceholderBody,
} from "@/components/chat/MessageAttachment";
import { ChatCameraModal } from "@/components/chat/ChatCameraModal";
import { ForwardModal } from "@/components/chat/ForwardModal";
import { ReportUserModal } from "@/components/ui/ReportUserModal";
import {
  resolveUserIdByUsername,
  uploadChatMedia,
} from "@/lib/data/chatMediaClient";
import { EnablePushBanner } from "@/components/chat/EnablePushBanner";
import {
  AlertIcon,
  CloseIcon,
  EyeIcon,
  EyeOffIcon,
  MessageSquareIcon,
  PlusIcon,
  SearchIcon,
  ShoppingBagIcon,
} from "@/components/ui/Icons";

function extractConversationProduct(conv, enquiryContext, activePeerUsername) {
  if (
    enquiryContext?.itemTitle &&
    (!enquiryContext.recipientTo ||
      normalizeUsername(enquiryContext.recipientTo) ===
        normalizeUsername(conv?.username || ""))
  ) {
    return {
      title: enquiryContext.itemTitle,
      price: enquiryContext.itemPrice || "",
      url: enquiryContext.itemUrl || "",
      fromUrl: true,
    };
  }
  const msgs = conv?.messages || [];
  for (let i = msgs.length - 1; i >= 0; i--) {
    const body = msgs[i]?.body || "";
    const match = body.match(
      /enquiring about "([^"]+)"(?:\s*\((₦[\d,]+)\))? on MOUAU Connect(?:\s*\((\/marketplace\/[a-z0-9-]+)\))?/i
    );
    if (match) {
      return {
        title: match[1],
        price: match[2] || "",
        url: match[3] || "",
        fromUrl: false,
      };
    }
  }
  if (
    enquiryContext?.itemTitle &&
    activePeerUsername &&
    normalizeUsername(activePeerUsername) === normalizeUsername(conv?.username || "")
  ) {
    return {
      title: enquiryContext.itemTitle,
      price: enquiryContext.itemPrice || "",
      url: enquiryContext.itemUrl || "",
      fromUrl: true,
    };
  }
  return null;
}

/* Custom read receipt: closed eye = sent, open eye = recipient has opened it */
function SeenEye({ read, className = "h-3.5 w-3.5" }) {
  return (
    <span
      role="img"
      aria-label={read ? "Seen" : "Sent, not yet seen"}
      title={read ? "Seen" : "Sent"}
      className={`inline-flex shrink-0 items-center transition-colors duration-300 ${
        read ? "text-emerald-200" : "text-white/70"
      }`}
    >
      {read ? (
        <EyeIcon className={className} />
      ) : (
        <EyeOffIcon className={className} />
      )}
    </span>
  );
}

const EDIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

function isWithinEditWindow(createdAt) {
  const ms = Date.parse(createdAt || "");
  if (!Number.isFinite(ms)) return false;
  return Date.now() - ms <= EDIT_WINDOW_MS;
}

const QUICK_EMOJIS = [
  "👍",
  "❤️",
  "😂",
  "🔥",
  "🙏",
  "🎉",
  "😍",
  "😎",
  "💯",
  "🤝",
  "👋",
  "✅",
];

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

function TypingDots({ className = "" }) {
  return (
    <span
      aria-label="Composing"
      className={`inline-flex items-center gap-1 ${className}`}
    >
      <span
        style={{ animationDelay: "0ms" }}
        className="typing-dot h-2 w-2 rounded-full bg-emerald-400"
      />
      <span
        style={{ animationDelay: "160ms" }}
        className="typing-dot h-2 w-2 rounded-full bg-emerald-400"
      />
      <span
        style={{ animationDelay: "320ms" }}
        className="typing-dot h-2 w-2 rounded-full bg-emerald-400"
      />
    </span>
  );
}

function ChatAvatar({ url, name, sizeClass = "h-11 w-11", online = false }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [url]);

  return (
    <div className="relative shrink-0">
      {url && !failed ? (
        <img
          src={url}
          alt={name || "Member avatar"}
          onError={() => setFailed(true)}
          className={`${sizeClass} rounded-full object-cover ring-1 ring-brand-500/35`}
        />
      ) : (
        <div
          className={`flex ${sizeClass} items-center justify-center rounded-full bg-brand-600/25 text-xs font-bold text-brand-200 ring-1 ring-brand-500/30`}
        >
          {initials((name || "?").replace(/^@/, ""))}
        </div>
      )}
      {online && (
        <span
          aria-label="Online"
          title="Online now"
          className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-forest-950"
        />
      )}
    </div>
  );
}

function getPeerKey(msg, currentUserId) {
  const isMe = msg.sender_id === currentUserId;
  const rawUsername = isMe ? msg.recipient_username : msg.sender_username;
  if (rawUsername) return normalizeUsername(rawUsername);
  const peerId = isMe ? msg.recipient_id : msg.sender_id;
  return peerId || "unknown";
}

function MessagesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromParam = sanitizeNextUrl(searchParams.get("from") || "", "");
  const { user, profile, showToast } = useAuthGate();
  const { onlineUsernames } = usePresence();
  const { startCall, phase: callPhase } = useCall();
  const recorder = useVoiceRecorder();
  const fileInputRef = useRef(null);
  const photoInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [pendingPhoto, setPendingPhoto] = useState(null); // { file, previewUrl, viewOnce }
  const [cameraOpen, setCameraOpen] = useState(false);

  const [messages, setMessages] = useState([]);
  const [avatarMap, setAvatarMap] = useState({});
  const fetchedAvatarsRef = useRef(new Set());
  const [avatarPreview, setAvatarPreview] = useState(null); // { url, name, username }
  const [blockedUsernames, setBlockedUsernames] = useState(() => new Set());
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [selectedMsgIds, setSelectedMsgIds] = useState(() => new Set());
  const [forwardItems, setForwardItems] = useState(null);
  const [typingPeers, setTypingPeers] = useState(() => new Set());
  const typingChannelRef = useRef(null);
  const typingTimersRef = useRef(new Map());
  const lastTypingSentRef = useRef(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [chatFilter, setChatFilter] = useState("all"); // all | unread

  const [activePeer, setActivePeer] = useState(() => {
    const to = normalizeUsername(searchParams.get("to") || "");
    const sellerId = (searchParams.get("sellerId") || "").trim();
    if (!to && !sellerId) return null;
    return {
      id: sellerId || null,
      username: to || "",
      name: searchParams.get("name") || (to ? `@${to}` : "Seller"),
    };
  });

  const { style: mobileChatStyle, syncViewport: syncMobileChatViewport } =
    useMobileChatViewport(Boolean(activePeer), 1024);

  // Incoming listing/service enquiry context from URL parameters
  const [enquiryContext, setEnquiryContext] = useState(() => {
    const itemTitle = (searchParams.get("itemTitle") || "").trim();
    const itemPrice = (searchParams.get("itemPrice") || "").trim();
    const rawUrl = (searchParams.get("itemUrl") || "").trim();
    const itemUrl = rawUrl ? sanitizeNextUrl(rawUrl, "") : "";
    const recipientName = (searchParams.get("name") || "").trim();
    const recipientTo = normalizeUsername(searchParams.get("to") || "");
    if (!itemTitle) return null;
    return { itemTitle, itemPrice, itemUrl, recipientName, recipientTo };
  });

  // New chat inline bar
  const [showNewChat, setShowNewChat] = useState(false);
  const [newChatUsername, setNewChatUsername] = useState("");
  const [newChatError, setNewChatError] = useState("");
  const [newChatResults, setNewChatResults] = useState([]);
  const [searchingNewChat, setSearchingNewChat] = useState(false);

  useEffect(() => {
    if (!showNewChat) {
      setNewChatResults([]);
      return;
    }
    const q = newChatUsername.trim().replace(/^@+/, "");
    if (q.length < 2) {
      setNewChatResults([]);
      setSearchingNewChat(false);
      return;
    }
    let active = true;
    setSearchingNewChat(true);
    const timer = setTimeout(() => {
      searchPublicProfiles(q, 8).then((rows) => {
        if (!active) return;
        setNewChatResults(rows);
        setSearchingNewChat(false);
      });
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [showNewChat, newChatUsername]);

  // Composer state
  const [draft, setDraft] = useState("");
  const [showEmojis, setShowEmojis] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");

  // Reply, edit, delete & per-user hidden message state
  const [replyingTo, setReplyingTo] = useState(null); // { id, sender, body }
  const [editingMsg, setEditingMsg] = useState(null); // full msg object
  const [openMenuId, setOpenMenuId] = useState(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState(null);
  const [hiddenMsgIds, setHiddenMsgIds] = useState(() => new Set());
  const [swipeState, setSwipeState] = useState({ id: null, offset: 0 }); // live swipe-right feedback

  const gestureRef = useRef({
    msg: null,
    canReply: false,
    startX: 0,
    startY: 0,
    mode: null, // null | "swipe" | "scroll"
    offset: 0,
    hapticFired: false,
    holdTimer: null,
  });
  const menuOpenedAtRef = useRef(0);

  // Clear multi-select when switching conversations
  useEffect(() => {
    setSelectedMsgIds(new Set());
  }, [activePeer?.username]);

  // Load per-user "deleted for me" IDs from localStorage
  useEffect(() => {
    if (!user?.id || typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(`mouau_hidden_msgs_${user.id}`);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) setHiddenMsgIds(new Set(parsed));
    } catch {}
  }, [user?.id]);

  // Close message action menu on outside click or Escape (ignores trailing tap right after long-press)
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

  const [showScrollDown, setShowScrollDown] = useState(false);
  const threadEndRef = useRef(null);
  const threadListRef = useRef(null);
  const inputRef = useRef(null);
  const appliedContextKeyRef = useRef("");

  // Sync incoming URL parameters (to, sellerId, name, itemTitle, itemPrice, itemUrl) and prefill starter draft once
  useEffect(() => {
    let active = true;
    const to = normalizeUsername(searchParams.get("to") || "");
    const sellerId = (searchParams.get("sellerId") || "").trim();
    const name = (searchParams.get("name") || "").trim();
    const itemTitle = (searchParams.get("itemTitle") || "").trim();
    const itemPrice = (searchParams.get("itemPrice") || "").trim();
    const rawUrl = (searchParams.get("itemUrl") || "").trim();
    const itemUrl = rawUrl ? sanitizeNextUrl(rawUrl, "") : "";

    if (to) {
      setActivePeer({
        id: sellerId || null,
        username: to,
        name: name || `@${to}`,
      });
    } else if (sellerId) {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        supabase
          .from("public_profiles")
          .select("id, username, full_name")
          .eq("id", sellerId)
          .maybeSingle()
          .then(({ data }) => {
            if (!active) return;
            const resolvedUser = normalizeUsername(data?.username || "");
            setActivePeer({
              id: sellerId,
              username: resolvedUser || sellerId,
              name: name || data?.full_name || "Seller",
            });
          });
      }
    }

    if (itemTitle) {
      setEnquiryContext({
        itemTitle,
        itemPrice,
        itemUrl,
        recipientName: name,
        recipientTo: to,
      });

      const contextKey = `${to}|${sellerId}|${name}|${itemTitle}|${itemPrice}|${itemUrl}`;
      if (appliedContextKeyRef.current !== contextKey) {
        appliedContextKeyRef.current = contextKey;
        const greetingTarget = name || (to ? `@${to}` : "there");
        const pricePart = itemPrice ? ` (${itemPrice})` : "";
        const urlPart = itemUrl ? ` (${itemUrl})` : "";
        const starter = `Hi ${greetingTarget}, I'm enquiring about "${itemTitle}"${pricePart} on MOUAU Connect${urlPart}. Is it still available?`;
        setDraft((prev) => (prev.trim() ? prev : starter));
      }

      if (!to && !sellerId) {
        setShowNewChat(true);
      }
    }

    return () => {
      active = false;
    };
  }, [searchParams]);

  const handleCloseConversation = () => {
    setActivePeer(null);
    if (searchParams.get("to") || searchParams.get("sellerId")) {
      const targetUrl = fromParam
        ? `/dashboard/messages?from=${encodeURIComponent(fromParam)}`
        : "/dashboard/messages";
      router.replace(targetUrl, { scroll: false });
    }
  };

  // Initial load + 12s background polling (stable; Realtime deferred until DB setup)
  const loadMessages = async () => {
    if (!user?.id) return;
    try {
      const rows = await fetchDirectMessages(user.id);
      setMessages(rows);
      setLoadError("");
    } catch {
      setLoadError("Unable to load messages right now. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    if (!user?.id) return;

    const load = async () => {
      try {
        const rows = await fetchDirectMessages(user.id);
        if (!mounted) return;
        setMessages(rows);
        setLoadError("");
      } catch {
        if (!mounted) return;
        setLoadError("Unable to refresh messages right now.");
      } finally {
        if (mounted) setLoading(false);
      }
    };

    load();
    fetchBlockedChatUsernames(user.id).then((list) => {
      if (mounted) {
        setBlockedUsernames(new Set((list || []).map((u) => normalizeUsername(u))));
      }
    });
    const interval = setInterval(load, 12000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [user?.id]);

  const myUsername = normalizeUsername(
    profile?.username || user?.user_metadata?.username || ""
  );
  const myDisplayName =
    profile?.full_name || user?.user_metadata?.full_name || "Me";

  // Group flat messages into WhatsApp/Messenger-style conversations
  const conversations = useMemo(() => {
    const map = new Map();

    // Always include a WhatsApp-style "Message yourself" self-chat entry
    if (myUsername) {
      map.set(myUsername, {
        key: myUsername,
        username: myUsername,
        name: `${myDisplayName} (You)`,
        isSelf: true,
        lastMessage: null,
        unreadCount: 0,
        messages: [],
      });
    }

    for (const msg of messages) {
      const isMe = msg.sender_id === user?.id;
      if (
        hiddenMsgIds.has(msg.id) ||
        (isMe && msg.deleted_for_sender) ||
        (!isMe && msg.deleted_for_recipient)
      ) {
        continue;
      }
      const key = getPeerKey(msg, user?.id);
      const isSelfMsg =
        Boolean(myUsername && key === myUsername) ||
        (msg.sender_id === user?.id && msg.recipient_id === user?.id);
      const peerUsername = normalizeUsername(
        isMe ? msg.recipient_username || "" : msg.sender_username || ""
      );
      const peerName = isSelfMsg
        ? `${myDisplayName} (You)`
        : isMe
        ? msg.recipient_name || (peerUsername ? `@${peerUsername}` : "Member")
        : msg.sender_name || (peerUsername ? `@${peerUsername}` : "Member");

      if (!map.has(key)) {
        map.set(key, {
          key,
          username: peerUsername || key,
          name: peerName,
          isSelf: isSelfMsg,
          lastMessage: msg,
          unreadCount: 0,
          messages: [],
        });
      }

      const conv = map.get(key);
      if (!conv.lastMessage) {
        conv.lastMessage = msg;
      }
      if (conv.name.startsWith("@") && peerName && !peerName.startsWith("@")) {
        conv.name = peerName;
      }
      if (!isMe && !isSelfMsg && !msg.is_read) {
        conv.unreadCount += 1;
      }
      conv.messages.push(msg);
    }

    if (activePeer?.username && !map.has(activePeer.username)) {
      const isSelfActive = Boolean(myUsername && activePeer.username === myUsername);
      map.set(activePeer.username, {
        key: activePeer.username,
        username: activePeer.username,
        name: isSelfActive
          ? `${myDisplayName} (You)`
          : activePeer.name || `@${activePeer.username}`,
        isSelf: isSelfActive,
        lastMessage: null,
        unreadCount: 0,
        messages: [],
      });
    }

    const list = Array.from(map.values()).map((c) => ({
      ...c,
      messages: [...c.messages].sort(
        (a, b) => new Date(a.created_at) - new Date(b.created_at)
      ),
    }));

    list.sort((a, b) => {
      const tA = a.lastMessage
        ? new Date(a.lastMessage.created_at).getTime()
        : a.isSelf
        ? 0
        : Date.now();
      const tB = b.lastMessage
        ? new Date(b.lastMessage.created_at).getTime()
        : b.isSelf
        ? 0
        : Date.now();
      return tB - tA;
    });

    return list;
  }, [messages, user?.id, activePeer, hiddenMsgIds, myUsername, myDisplayName]);

  // Real-time typing indicator channel (broadcasts & listens without DB writes)
  useEffect(() => {
    if (!myUsername) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const channel = supabase.channel("mouau:typing", {
      config: { broadcast: { ack: false, self: false } },
    });
    typingChannelRef.current = channel;

    channel.on("broadcast", { event: "typing" }, ({ payload }) => {
      const from = normalizeUsername(payload?.from || "");
      const to = normalizeUsername(payload?.to || "");
      if (!from || to !== myUsername) return;

      const existingTimer = typingTimersRef.current.get(from);
      if (existingTimer) clearTimeout(existingTimer);

      if (payload?.typing) {
        setTypingPeers((prev) => {
          if (prev.has(from)) return prev;
          const next = new Set(prev);
          next.add(from);
          return next;
        });
        const timer = setTimeout(() => {
          setTypingPeers((prev) => {
            if (!prev.has(from)) return prev;
            const next = new Set(prev);
            next.delete(from);
            return next;
          });
          typingTimersRef.current.delete(from);
        }, 3500);
        typingTimersRef.current.set(from, timer);
      } else {
        setTypingPeers((prev) => {
          if (!prev.has(from)) return prev;
          const next = new Set(prev);
          next.delete(from);
          return next;
        });
        typingTimersRef.current.delete(from);
      }
    });

    channel.subscribe();

    return () => {
      typingChannelRef.current = null;
      typingTimersRef.current.forEach((t) => clearTimeout(t));
      typingTimersRef.current.clear();
      supabase.removeChannel(channel);
    };
  }, [myUsername]);

  const emitTyping = (isTyping) => {
    const channel = typingChannelRef.current;
    const to = normalizeUsername(currentConversation?.username || "");
    if (!channel || !myUsername || !to || currentConversation?.isSelf) return;
    const now = Date.now();
    if (isTyping && now - lastTypingSentRef.current < 1300) return;
    lastTypingSentRef.current = isTyping ? now : 0;
    channel.send({
      type: "broadcast",
      event: "typing",
      payload: { from: myUsername, to, typing: Boolean(isTyping) },
    });
  };

  const filteredConversations = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return conversations.filter((c) => {
      if (chatFilter === "unread" && c.unreadCount === 0) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        c.lastMessage?.body?.toLowerCase().includes(q)
      );
    });
  }, [conversations, searchTerm, chatFilter]);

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

  // Auto-scroll to latest message
  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [currentConversation?.username, currentConversation?.messages.length]);

  const openNewChatWithUser = (targetUsername, targetName) => {
    const clean = normalizeUsername(targetUsername);
    if (!clean) return;
    const isSelf = Boolean(myUsername && clean === myUsername);
    setActivePeer({
      username: clean,
      name: isSelf ? `${myDisplayName} (You)` : targetName || `@${clean}`,
    });
    setNewChatUsername("");
    setNewChatResults([]);
    setShowNewChat(false);
  };

  const handleStartNewChat = async (e) => {
    e.preventDefault();
    setNewChatError("");
    const raw = newChatUsername.trim().replace(/^@+/, "");
    const clean = normalizeUsername(raw);
    if (!raw) {
      return setNewChatError("Enter a member's name or username.");
    }
    const exactMatch = newChatResults.find(
      (p) => normalizeUsername(p.username) === clean
    );
    if (exactMatch) {
      openNewChatWithUser(exactMatch.username, exactMatch.full_name);
      return;
    }
    if (newChatResults.length > 0) {
      openNewChatWithUser(newChatResults[0].username, newChatResults[0].full_name);
      return;
    }
    const fetched = await searchPublicProfiles(raw, 5);
    if (fetched.length > 0) {
      openNewChatWithUser(fetched[0].username, fetched[0].full_name);
      return;
    }
    if (!clean) {
      return setNewChatError("No member found matching that name.");
    }
    openNewChatWithUser(clean, `@${clean}`);
  };

  const handleSend = async (e) => {
    if (e) e.preventDefault();
    if (!currentConversation || sending) return;
    emitTyping(false);
    setSendError("");

    const cleanBody = draft.trim();
    if (!cleanBody) return;

    const cleanTo = normalizeUsername(currentConversation.username);

    // Handle editing an existing message (enforces 10-minute window)
    if (editingMsg) {
      if (!isWithinEditWindow(editingMsg.created_at)) {
        setEditingMsg(null);
        setDraft("");
        showToast("Messages can only be edited within 10 minutes of sending.");
        return;
      }
      if (cleanBody === (editingMsg.body || "").trim()) {
        setEditingMsg(null);
        setDraft("");
        return;
      }
      setSending(true);
      setShowEmojis(false);
      const targetId = editingMsg.id;
      const { message: updated, error } = await editDirectMessage(
        targetId,
        user.id,
        cleanBody
      );
      setSending(false);
      if (error) {
        setSendError(error);
        return;
      }
      setMessages((prev) =>
        prev.map((m) =>
          m.id === targetId
            ? {
                ...m,
                ...(updated || {}),
                body: cleanBody,
                edited_at: updated?.edited_at || new Date().toISOString(),
              }
            : m
        )
      );
      setEditingMsg(null);
      setDraft("");
      showToast("Message edited");
      inputRef.current?.focus();
      return;
    }

    setSending(true);
    setShowEmojis(false);

    const activeReply = replyingTo;
    const tempId = `optimistic-${Date.now()}`;
    const optimisticMsg = {
      id: tempId,
      sender_id: user.id,
      sender_name:
        profile?.full_name || user?.user_metadata?.full_name || "MOUAU Member",
      sender_username: profile?.username || user?.user_metadata?.username || null,
      recipient_id: null,
      recipient_username: cleanTo,
      recipient_name: currentConversation.name || cleanTo,
      body: cleanBody,
      reply_to_id: activeReply?.id || null,
      reply_to_sender: activeReply?.sender || null,
      reply_to_body: activeReply?.body || null,
      is_read: false,
      created_at: new Date().toISOString(),
      _optimistic: true,
    };

    setMessages((prev) => [optimisticMsg, ...prev]);
    setDraft("");
    setReplyingTo(null);

    const { message, error } = await sendDirectMessage({
      senderId: user.id,
      senderName:
        profile?.full_name || user?.user_metadata?.full_name || "MOUAU Member",
      senderUsername: profile?.username || user?.user_metadata?.username || null,
      recipientId:
        activePeer?.username === currentConversation.username
          ? activePeer?.id || null
          : null,
      recipientUsername: cleanTo,
      recipientName: currentConversation.name || cleanTo,
      body: cleanBody,
      replyTo: activeReply,
    });
    setSending(false);

    if (error) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setDraft(cleanBody);
      if (activeReply) setReplyingTo(activeReply);
      setSendError(error);
      return;
    }

    setMessages((prev) =>
      prev.map((m) => (m.id === tempId ? message : m))
    );
    inputRef.current?.focus();
  };

  const getMessageSnippet = (msg) => {
    if (msg.is_deleted || msg.body === "🚫 This message was deleted") {
      return "Deleted message";
    }
    if (msg.attachment_type === "image") {
      return msg.is_view_once ? "① Photo (View once)" : "📷 Photo";
    }
    if (msg.attachment_type === "video") return "🎬 Video";
    if (msg.attachment_type === "audio") return "🎤 Voice note";
    if (msg.attachment_type === "file") return `📎 ${msg.attachment_name || "File"}`;
    return String(msg.body || "").slice(0, 120);
  };

  const handleStartReply = (msg) => {
    const isMe = msg.sender_id === user?.id;
    setEditingMsg(null);
    setOpenMenuId(null);
    setReplyingTo({
      id: msg.id,
      sender: isMe ? "You" : msg.sender_name || currentConversation?.name || "Member",
      body: getMessageSnippet(msg),
    });
    inputRef.current?.focus();
  };

  const handleStartEdit = (msg) => {
    if (!isWithinEditWindow(msg.created_at)) {
      setOpenMenuId(null);
      showToast("Messages can only be edited within 10 minutes of sending.");
      return;
    }
    setReplyingTo(null);
    setOpenMenuId(null);
    setEditingMsg(msg);
    setDraft(msg.body || "");
    inputRef.current?.focus();
  };

  const handleDeleteForEveryone = async (msg) => {
    if (!user?.id || !msg?.id) return;
    setOpenMenuId(null);
    const { message: updated, error } = await deleteMessageForEveryone(
      msg.id,
      user.id
    );
    if (error) {
      showToast(error);
      return;
    }
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msg.id
          ? {
              ...m,
              ...(updated || {}),
              body: "🚫 This message was deleted",
              is_deleted: true,
              attachment_url: null,
              attachment_type: null,
              attachment_name: null,
            }
          : m
      )
    );
    if (editingMsg?.id === msg.id) {
      setEditingMsg(null);
      setDraft("");
    }
    showToast("Message deleted for everyone");
  };

  const handleDeleteForMe = async (msg) => {
    if (!user?.id || !msg?.id) return;
    setOpenMenuId(null);
    const isMe = msg.sender_id === user.id;

    setHiddenMsgIds((prev) => {
      const next = new Set(prev);
      next.add(msg.id);
      try {
        window.localStorage.setItem(
          `mouau_hidden_msgs_${user.id}`,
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

    await deleteMessageForMe(msg.id, user.id, isMe);
    showToast("Message removed for you");
  };

  const handleCopyMessage = async (msg) => {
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
      showToast("Message copied");
    } catch {
      showToast("Could not copy message.");
    }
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

  const handleBubblePointerDown = (e, msg, canReply) => {
    if (msg._optimistic) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    cancelHoldTimer();
    const isInteractive = Boolean(
      e.target?.closest?.("a, button, input, textarea, [role='slider']")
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

  const handleBubblePointerMove = (e) => {
    const g = gestureRef.current;
    if (!g.msg || g.mode === "scroll" || g.mode === "held") return;

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;

    if (Math.hypot(dx, dy) > 8) {
      cancelHoldTimer();
    }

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

  const handleBubblePointerEnd = () => {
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
    const el = document.getElementById(`chat-msg-${targetId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedMsgId(targetId);
    setTimeout(() => {
      setHighlightedMsgId((cur) => (cur === targetId ? null : cur));
    }, 1600);
  };

  const handleInsertEmoji = (emoji) => {
    setDraft((prev) => `${prev}${emoji}`);
    inputRef.current?.focus();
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

  /* ---------- photos, files and voice notes ---------- */
  const sendAttachment = async ({
    blob,
    name,
    kind,
    duration = null,
    viewOnce = false,
    caption = "",
    fallbackExt,
  }) => {
    if (!currentConversation) return;
    setSendError("");

    const cleanTo = normalizeUsername(currentConversation.username);

    const defaultLabel =
      kind === "file"
        ? `📎 ${name}`
        : kind === "image" && viewOnce
        ? ATTACHMENT_LABELS.view_once_image
        : kind === "video" && viewOnce
        ? ATTACHMENT_LABELS.view_once_video
        : ATTACHMENT_LABELS[kind];
    const label = caption.trim() || defaultLabel;
    const senderName =
      profile?.full_name || user?.user_metadata?.full_name || "MOUAU Member";
    const senderUsername = profile?.username || user?.user_metadata?.username || null;

    setUploading(true);
    const tempId = `optimistic-${Date.now()}`;
    const localUrl = URL.createObjectURL(blob);
    setMessages((prev) => [
      {
        id: tempId,
        sender_id: user.id,
        sender_name: senderName,
        sender_username: senderUsername,
        recipient_id: null,
        recipient_username: cleanTo,
        recipient_name: currentConversation.name || cleanTo,
        body: label,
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
      ...prev,
    ]);

    const { url, error: upErr } = await uploadChatMedia(user.id, blob, {
      name,
      fallbackExt,
    });
    if (upErr) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setUploading(false);
      return setSendError(upErr);
    }

    const { message, error } = await sendDirectMessage({
      senderId: user.id,
      senderName,
      senderUsername,
      recipientId:
        activePeer?.username === currentConversation.username
          ? activePeer?.id || null
          : null,
      recipientUsername: cleanTo,
      recipientName: currentConversation.name || cleanTo,
      body: label,
      attachment: { url, type: kind, name, duration, viewOnce },
    });
    setUploading(false);

    if (error) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      return setSendError(
        /attachment_|is_view_once/.test(error)
          ? "Please run the latest chat SQL migration in Supabase to enable this feature."
          : error
      );
    }
    setMessages((prev) => prev.map((m) => (m.id === tempId ? message : m)));
  };

  const handlePickedFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const isImage = file.type.startsWith("image/");
    const isVideo = file.type.startsWith("video/");
    if (isImage || isVideo) {
      // Open preview tray so user can tap "View once" before sending
      setPendingPhoto({
        file,
        kind: isVideo ? "video" : "image",
        previewUrl: URL.createObjectURL(file),
        viewOnce: false,
      });
      return;
    }
    sendAttachment({
      blob: file,
      name: file.name || "file",
      kind: "file",
      fallbackExt: "bin",
    });
  };

  const handleSendPendingPhoto = async () => {
    if (!pendingPhoto) return;
    const { file, viewOnce, kind = "image" } = pendingPhoto;
    const caption = draft;
    setPendingPhoto(null);
    setDraft("");
    await sendAttachment({
      blob: file,
      name: file.name || (kind === "video" ? "video.mp4" : "photo.jpg"),
      kind,
      viewOnce,
      caption,
      fallbackExt: kind === "video" ? "mp4" : "jpg",
    });
  };

  const handleViewOnceOpened = async (msg) => {
    if (!user?.id || !msg?.id) return;
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msg.id ? { ...m, view_once_opened: true, is_read: true } : m
      )
    );
    await markViewOnceOpened(msg.id, user.id);
  };

  const handleMicToggle = async () => {
    if (recorder.recording) {
      const result = await recorder.stop();
      if (result) {
        sendAttachment({
          blob: result.blob,
          name: `voice-note.${result.ext}`,
          kind: "audio",
          duration: result.duration,
          fallbackExt: result.ext,
        });
      } else {
        showToast("Voice note was too short.");
      }
      return;
    }
    const started = await recorder.start();
    if (!started && recorder.error) showToast(recorder.error);
  };

  /* ---------- voice & video calls ---------- */
  const handleCall = async (video) => {
    if (!currentConversation) return;
    if (callPhase !== "idle") return showToast("You are already in a call.");

    const peerUsername = normalizeUsername(currentConversation.username);
    let peerId =
      currentConversation.messages.find((m) => m.sender_id !== user?.id)?.sender_id ||
      currentConversation.messages.find((m) => m.sender_id === user?.id && m.recipient_id)
        ?.recipient_id ||
      null;
    if (!peerId) peerId = await resolveUserIdByUsername(peerUsername);
    if (!peerId) {
      return showToast("This member can't receive calls (no public profile found).");
    }

    const peerAvatar = avatarMap[peerUsername]?.avatar_url || null;

    startCall(
      {
        id: peerId,
        name: currentConversation.name,
        username: peerUsername,
        avatar_url: peerAvatar,
      },
      video
    );
  };

  const isCurrentPeerBlocked = Boolean(
    currentConversation &&
      !currentConversation.isSelf &&
      blockedUsernames.has(normalizeUsername(currentConversation.username))
  );

  const handleToggleBlockPeer = async () => {
    if (!currentConversation || !user?.id || currentConversation.isSelf) return;
    setHeaderMenuOpen(false);
    const peerUsername = normalizeUsername(currentConversation.username);
    if (isCurrentPeerBlocked) {
      const { error } = await unblockChatUser(user.id, peerUsername);
      if (error) {
        showToast(error);
        return;
      }
      setBlockedUsernames((prev) => {
        const next = new Set(prev);
        next.delete(peerUsername);
        return next;
      });
      showToast(`Unblocked ${currentConversation.name}`);
    } else {
      const peerId =
        currentConversation.messages.find((m) => m.sender_id !== user.id)
          ?.sender_id ||
        currentConversation.messages.find(
          (m) => m.sender_id === user.id && m.recipient_id
        )?.recipient_id ||
        null;
      const { error } = await blockChatUser(user.id, peerUsername, peerId);
      if (error) {
        showToast(error);
        return;
      }
      setBlockedUsernames((prev) => {
        const next = new Set(prev);
        next.add(peerUsername);
        return next;
      });
      showToast(`Blocked ${currentConversation.name}`);
    }
  };

  const selectionMode = selectedMsgIds.size > 0;
  const selectedMessages = useMemo(() => {
    if (!currentConversation || selectedMsgIds.size === 0) return [];
    return (currentConversation.messages || []).filter((m) =>
      selectedMsgIds.has(m.id)
    );
  }, [currentConversation, selectedMsgIds]);

  const canBulkForward = selectedMessages.some(
    (m) =>
      !m.is_deleted &&
      m.body !== "🚫 This message was deleted" &&
      !m.is_view_once
  );

  const canBulkDeleteEveryone =
    selectedMessages.length > 0 &&
    selectedMessages.every(
      (m) =>
        m.sender_id === user?.id &&
        !m.is_deleted &&
        m.body !== "🚫 This message was deleted"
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
    if (!user?.id || selectedMessages.length === 0) return;
    const targets = [...selectedMessages];
    const ids = targets.map((m) => m.id).filter(Boolean);
    setHiddenMsgIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.add(id));
      try {
        window.localStorage.setItem(
          `mouau_hidden_msgs_${user.id}`,
          JSON.stringify(Array.from(next))
        );
      } catch {}
      return next;
    });
    setSelectedMsgIds(new Set());
    await Promise.allSettled(
      targets.map((m) =>
        deleteMessageForMe(m.id, user.id, m.sender_id === user.id)
      )
    );
    showToast(`Deleted ${targets.length} message${targets.length > 1 ? "s" : ""} for you`);
  };

  const handleBulkDeleteForEveryone = async () => {
    if (!user?.id || selectedMessages.length === 0) return;
    const targets = [...selectedMessages];
    setSelectedMsgIds(new Set());
    const results = await Promise.allSettled(
      targets.map((m) => deleteMessageForEveryone(m.id, user.id))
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
                body: "🚫 This message was deleted",
                is_deleted: true,
                attachment_url: null,
                attachment_type: null,
                attachment_name: null,
              }
            : m
        )
      );
      showToast(
        `Deleted ${updatedIds.size} message${updatedIds.size > 1 ? "s" : ""} for everyone`
      );
    } else {
      showToast("Could not delete selected messages for everyone.");
    }
  };

  const handleForwardConfirm = async (chosenTargets) => {
    if (!user?.id || !forwardItems?.length || !chosenTargets?.length) return;
    const senderName =
      profile?.full_name || user?.user_metadata?.full_name || "MOUAU Member";
    const senderUsername =
      profile?.username || user?.user_metadata?.username || null;
    const validItems = forwardItems.filter(
      (m) =>
        !m.is_deleted &&
        m.body !== "🚫 This message was deleted" &&
        !m.is_view_once
    );
    for (const target of chosenTargets) {
      for (const item of validItems) {
        await sendDirectMessage({
          senderId: user.id,
          senderName,
          senderUsername,
          recipientUsername: target.username,
          recipientName: target.name || `@${target.username}`,
          body: item.body || "",
          attachment: item.attachment_url
            ? {
                url: item.attachment_url,
                type: item.attachment_type || "file",
                name: item.attachment_name || null,
                duration: item.attachment_duration || null,
                viewOnce: false,
              }
            : null,
        });
      }
    }
    setForwardItems(null);
    setSelectedMsgIds(new Set());
    loadMessages();
    showToast(
      `Forwarded to ${chosenTargets.length} chat${chosenTargets.length > 1 ? "s" : ""}`
    );
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Batch-load real profile pictures for all visible chat peers
  const peerUsernamesKey = useMemo(() => {
    const names = new Set();
    for (const c of conversations) {
      if (c.username) names.add(c.username.toLowerCase());
    }
    if (activePeer?.username) names.add(activePeer.username.toLowerCase());
    return Array.from(names).sort().join(",");
  }, [conversations, activePeer?.username]);

  useEffect(() => {
    if (!peerUsernamesKey) return;
    const all = peerUsernamesKey.split(",").filter(Boolean);
    const missing = all.filter((u) => !fetchedAvatarsRef.current.has(u));
    if (missing.length === 0) return;

    missing.forEach((u) => fetchedAvatarsRef.current.add(u));
    let cancelled = false;
    fetchPublicAvatarsByUsernames(missing).then((res) => {
      if (cancelled || !res || Object.keys(res).length === 0) return;
      setAvatarMap((prev) => ({ ...prev, ...res }));
    });
    return () => {
      cancelled = true;
    };
  }, [peerUsernamesKey]);

  const totalUnread = conversations.reduce((acc, c) => acc + c.unreadCount, 0);

  return (
    <div className="flex h-full min-h-0 flex-col space-y-3 overflow-hidden sm:space-y-4 lg:space-y-3">
      {/* Header (hidden on mobile when inside an active chat so composer fits cleanly) */}
      <div
        className={`flex items-center justify-between gap-3 ${
          activePeer ? "hidden lg:flex" : "flex"
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <MarketplaceBackButton
            mode="to-marketplace"
            explicitHref={fromParam}
            fallbackHref="/marketplace"
            ariaLabel="Back to Marketplace"
          />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              MOUAU Messenger
            </p>
            <h1 className="mt-0.5 truncate text-xl font-bold tracking-tight text-white sm:text-2xl">
              Chats
              {totalUnread > 0 && (
                <span className="ml-2 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-brand-600 px-1.5 align-middle text-[11px] font-bold text-white">
                  {totalUnread}
                </span>
              )}
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/dashboard/account"
            aria-label="Chat & Privacy Settings"
            title="Settings (Online Status & Privacy)"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-slate-300 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </Link>
          <button
            type="button"
            onClick={() => setShowNewChat((v) => !v)}
            className="btn-primary px-3.5 py-2"
          >
            <PlusIcon className="h-4 w-4" />
            <span>New Chat</span>
          </button>
        </div>
      </div>

      {/* 1-tap Background Pop-up Notification Opt-in */}
      <EnablePushBanner />

      {/* Load Error Banner */}
      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200"
        >
          <span className="inline-flex items-center gap-2">
            <AlertIcon className="h-4 w-4 shrink-0" />
            <span>{loadError}</span>
          </span>
          <button
            type="button"
            onClick={loadMessages}
            className="rounded-lg border border-rose-400/30 bg-rose-500/15 px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-rose-500/25"
          >
            Retry
          </button>
        </div>
      )}

      {/* Pending Listing Enquiry Banner when no recipient username was supplied */}
      {enquiryContext && !activePeer && (
        <div className="surface-panel flex flex-wrap items-start justify-between gap-3 border-brand-500/30 bg-brand-600/10 p-3.5 text-xs">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              Listing Enquiry Ready
            </p>
            <p className="mt-0.5 font-semibold text-white">
              {enquiryContext.itemTitle}
            </p>
            <p className="mt-1 text-slate-300">
              {enquiryContext.recipientName
                ? `Enter ${enquiryContext.recipientName}'s @username below or pick a chat to send your prefilled enquiry.`
                : "Enter the member's @username below or pick a chat to send your prefilled enquiry."}
            </p>
            {enquiryContext.itemUrl && (
              <Link
                href={enquiryContext.itemUrl}
                className="mt-1.5 inline-block font-semibold text-brand-300 hover:underline"
              >
                View listing →
              </Link>
            )}
          </div>
          <button
            type="button"
            onClick={() => setEnquiryContext(null)}
            aria-label="Dismiss enquiry banner"
            className="rounded-lg p-1 text-slate-400 transition hover:bg-white/[0.08] hover:text-white"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Inline New Chat Bar */}
      {showNewChat && (
        <div className="surface-panel space-y-2.5 p-3.5">
          <form
            onSubmit={handleStartNewChat}
            className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
          >
            <div className="relative flex-1">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={newChatUsername}
                onChange={(e) => {
                  setNewChatUsername(e.target.value);
                  setNewChatError("");
                }}
                placeholder="Type a member's name or @username (e.g. Chinedu or eduofdubai)"
                className="w-full rounded-xl border border-white/[0.12] bg-forest-950 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-400 focus:border-brand-500 focus:outline-none"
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
          </form>

          {newChatError && (
            <p className="text-xs text-rose-300">{newChatError}</p>
          )}

          {searchingNewChat && (
            <p className="text-[11px] text-slate-400">Searching members…</p>
          )}

          {!searchingNewChat && newChatResults.length > 0 && (
            <div className="max-h-52 divide-y divide-white/[0.06] overflow-y-auto rounded-xl border border-white/[0.08] bg-forest-950/90">
              {newChatResults.map((p) => (
                <button
                  key={p.id || p.username}
                  type="button"
                  onClick={() => openNewChatWithUser(p.username, p.full_name)}
                  className="flex w-full items-center gap-3 px-3 py-2 text-left transition hover:bg-white/[0.06]"
                >
                  <ChatAvatar
                    url={p.avatar_url}
                    name={p.full_name || p.username}
                    sizeClass="h-8 w-8"
                    online={onlineUsernames.has(normalizeUsername(p.username))}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-white">
                      {p.full_name || `@${p.username}`}
                    </p>
                    <p className="truncate text-[11px] text-brand-400">
                      @{p.username}
                      {p.department ? ` · ${p.department}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] font-medium text-brand-300">
                    Message →
                  </span>
                </button>
              ))}
            </div>
          )}

          {!searchingNewChat &&
            newChatUsername.trim().replace(/^@+/, "").length >= 2 &&
            newChatResults.length === 0 && (
              <p className="text-[11px] text-slate-400">
                No matching members found. Check the spelling or click Open Chat to try anyway.
              </p>
            )}
        </div>
      )}

      {/* WhatsApp / Messenger Two-Pane Shell */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-forest-900/90 shadow-2xl shadow-black/40 lg:grid lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)]">
        {/* LEFT PANE: Chat History List */}
        <aside
          className={`flex min-h-0 flex-1 flex-col overflow-hidden border-white/[0.08] bg-forest-950/80 lg:col-span-4 lg:flex-none lg:border-r ${
            activePeer ? "hidden lg:flex" : "flex"
          }`}
        >
          {/* Search & History Filters */}
          <div className="space-y-2.5 border-b border-white/[0.08] p-3">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search chats or messages…"
                className="w-full rounded-full border border-white/[0.08] bg-forest-900/90 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-400 focus:border-brand-500/60 focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setChatFilter("all")}
                className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                  chatFilter === "all"
                    ? "bg-brand-600/25 text-brand-300 ring-1 ring-inset ring-brand-500/35"
                    : "bg-white/[0.04] text-slate-400 hover:text-white"
                }`}
              >
                All ({conversations.length})
              </button>
              <button
                type="button"
                onClick={() => setChatFilter("unread")}
                className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                  chatFilter === "unread"
                    ? "bg-brand-600/25 text-brand-300 ring-1 ring-inset ring-brand-500/35"
                    : "bg-white/[0.04] text-slate-400 hover:text-white"
                }`}
              >
                Unread ({totalUnread})
              </button>
            </div>
          </div>

          {/* Conversations List */}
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
                  {searchTerm.trim()
                    ? `No chats matching "${searchTerm.trim()}"`
                    : chatFilter === "unread"
                    ? "No unread chats"
                    : "No chat history yet"}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {searchTerm.trim()
                    ? "Try a different name, @username, or keyword."
                    : chatFilter === "unread"
                    ? "You're all caught up on your messages."
                    : "Tap New Chat or visit any MOUAU member's profile to start messaging."}
                </p>
                {searchTerm.trim() ? (
                  <button
                    type="button"
                    onClick={() => setSearchTerm("")}
                    className="btn-secondary mt-4 px-4 py-2"
                  >
                    Clear Search
                  </button>
                ) : chatFilter === "unread" ? (
                  <button
                    type="button"
                    onClick={() => setChatFilter("all")}
                    className="btn-secondary mt-4 px-4 py-2"
                  >
                    View All Chats
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowNewChat(true)}
                    className="btn-primary mt-4 px-4 py-2"
                  >
                    Start a Conversation
                  </button>
                )}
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
                        <ChatAvatar
                          url={avatarMap[conv.username?.toLowerCase()]?.avatar_url}
                          name={conv.name}
                          sizeClass="h-11 w-11"
                          online={!conv.isSelf && onlineUsernames.has(normalizeUsername(conv.username))}
                        />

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
                          {(() => {
                            const convProduct = extractConversationProduct(
                              conv,
                              enquiryContext,
                              activePeer?.username
                            );
                            if (!convProduct) return null;
                            return (
                              <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] font-medium text-brand-300">
                                <ShoppingBagIcon className="h-3 w-3 shrink-0" />
                                <span className="truncate">{convProduct.title}</span>
                              </p>
                            );
                          })()}
                          <div className="mt-0.5 flex items-center justify-between gap-2">
                            {!conv.isSelf &&
                            typingPeers.has(normalizeUsername(conv.username)) ? (
                              <TypingDots className="py-1" />
                            ) : (
                            <p
                              className={`truncate text-xs ${
                                conv.unreadCount > 0
                                  ? "font-medium text-slate-200"
                                  : "text-slate-400"
                              }`}
                            >
                              {conv.lastMessage ? (
                                <>
                                  {lastIsMe && (
                                    <span className="mr-1 inline-flex align-middle text-brand-400">
                                      <SeenEye
                                        read={conv.lastMessage.is_read}
                                        className="h-3 w-3"
                                      />
                                    </span>
                                  )}
                                  {conv.lastMessage.body}
                                </>
                              ) : conv.isSelf ? (
                                "Message yourself (notes & saved media)"
                              ) : (
                                `Tap to message @${conv.username}`
                              )}
                            </p>
                            )}
                            {conv.unreadCount > 0 && (
                              <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-brand-600 px-1.5 text-[10px] font-bold text-white">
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

        {/* RIGHT PANE: Active WhatsApp / Messenger Chat (fixed full-width on mobile, fixed inside viewport on desktop) */}
        <section
          style={activePeer ? mobileChatStyle : undefined}
          className={`flex flex-col bg-[#060f08] lg:col-span-8 lg:min-h-0 lg:overflow-hidden ${
            activePeer
              ? "fixed inset-x-0 bottom-0 top-0 z-[60] flex lg:static lg:inset-auto lg:z-auto lg:h-full"
              : "hidden lg:flex"
          }`}
        >
          {currentConversation ? (
            <>
              {/* WhatsApp-Style Chat Header (or Bulk Selection Bar) */}
              {selectionMode ? (
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-brand-500/30 bg-forest-900/95 px-3 py-2.5 sm:px-4">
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
                    {canBulkForward && (
                      <button
                        type="button"
                        onClick={() => setForwardItems(selectedMessages)}
                        className="rounded-xl bg-brand-600/20 px-3 py-1.5 text-xs font-semibold text-brand-200 ring-1 ring-inset ring-brand-500/40 hover:bg-brand-600/30"
                      >
                        ↪ Forward
                      </button>
                    )}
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
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] bg-forest-900/95 px-3 py-2.5 sm:px-4">
                <div className="flex min-w-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCloseConversation}
                    aria-label="Back to Marketplace Inbox"
                    title="Back to Inbox"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.04] text-slate-200 transition hover:bg-white/[0.08] hover:text-white active:scale-95"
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

                  {(() => {
                    const activeAvatarUrl =
                      avatarMap[currentConversation.username?.toLowerCase()]?.avatar_url;
                    if (activeAvatarUrl) {
                      return (
                        <button
                          type="button"
                          onClick={() =>
                            setAvatarPreview({
                              url: activeAvatarUrl,
                              name: currentConversation.name,
                              username: currentConversation.username,
                            })
                          }
                          aria-label={`View ${currentConversation.name}'s profile picture`}
                          title="Tap to view profile picture"
                          className="shrink-0 rounded-full transition hover:opacity-90 active:scale-95"
                        >
                          <ChatAvatar
                            url={activeAvatarUrl}
                            name={currentConversation.name}
                            sizeClass="h-9 w-9"
                            online={
                              !currentConversation.isSelf &&
                              onlineUsernames.has(
                                normalizeUsername(currentConversation.username)
                              )
                            }
                          />
                        </button>
                      );
                    }
                    return (
                      <ChatAvatar
                        url={null}
                        name={currentConversation.name}
                        sizeClass="h-9 w-9"
                        online={
                          !currentConversation.isSelf &&
                          onlineUsernames.has(
                            normalizeUsername(currentConversation.username)
                          )
                        }
                      />
                    );
                  })()}

                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">
                      {currentConversation.name}
                    </p>
                    <div className="flex items-center gap-1.5 truncate text-[11px]">
                      <Link
                        href={`/people/${currentConversation.username}`}
                        className="truncate text-brand-400 hover:underline"
                      >
                        @{currentConversation.username}
                      </Link>
                      {!currentConversation.isSelf &&
                        onlineUsernames.has(
                          normalizeUsername(currentConversation.username)
                        ) && (
                          <span className="shrink-0 font-medium text-emerald-400">
                            · Online
                          </span>
                        )}
                    </div>
                  </div>
                </div>

                {/* WhatsApp/Messenger Action Icons */}
                <div className="flex shrink-0 items-center gap-1">
                  {!currentConversation.isSelf && !isCurrentPeerBlocked && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleCall(false)}
                        aria-label="Voice call"
                        title="Voice call"
                        className="flex h-9 w-9 items-center justify-center rounded-full text-slate-300 transition hover:bg-white/[0.08] hover:text-brand-300"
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
                        onClick={() => handleCall(true)}
                        aria-label="Video call"
                        title="Video call"
                        className="flex h-9 w-9 items-center justify-center rounded-full text-slate-300 transition hover:bg-white/[0.08] hover:text-brand-300"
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
                      onClick={() => setHeaderMenuOpen((v) => !v)}
                      aria-label="Chat options"
                      title="Chat options"
                      className="flex h-9 w-9 items-center justify-center rounded-full text-slate-300 transition hover:bg-white/[0.08] hover:text-white"
                    >
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                        <circle cx="12" cy="5" r="1.7" />
                        <circle cx="12" cy="12" r="1.7" />
                        <circle cx="12" cy="19" r="1.7" />
                      </svg>
                    </button>
                    {headerMenuOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-20"
                          onClick={() => setHeaderMenuOpen(false)}
                        />
                        <div className="surface-panel absolute right-0 top-11 z-30 w-44 overflow-hidden border border-white/[0.12] py-1 shadow-2xl">
                          <Link
                            href={`/people/${currentConversation.username}`}
                            onClick={() => setHeaderMenuOpen(false)}
                            className="block w-full px-3.5 py-2 text-left text-xs text-slate-200 hover:bg-white/[0.06]"
                          >
                            View profile
                          </Link>
                          {!currentConversation.isSelf && (
                            <>
                              <button
                                type="button"
                                onClick={handleToggleBlockPeer}
                                className={`block w-full px-3.5 py-2 text-left text-xs ${
                                  isCurrentPeerBlocked
                                    ? "text-emerald-300 hover:bg-emerald-500/10"
                                    : "text-rose-300 hover:bg-rose-500/10"
                                }`}
                              >
                                {isCurrentPeerBlocked ? "Unblock user" : "Block user"}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setHeaderMenuOpen(false);
                                  setReportModalOpen(true);
                                }}
                                className="block w-full px-3.5 py-2 text-left text-xs text-amber-300 hover:bg-amber-500/10"
                              >
                                Report user
                              </button>
                            </>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
              )}

              {/* Contextual Listing / Product Association Strip */}
              {(() => {
                const activeConvProduct = extractConversationProduct(
                  currentConversation,
                  enquiryContext,
                  activePeer?.username
                );
                if (!activeConvProduct) return null;
                return (
                  <div className="flex items-center justify-between gap-3 border-b border-brand-500/25 bg-brand-600/10 px-3.5 py-2.5 text-xs sm:px-4">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-brand-500/30 bg-brand-600/20 text-brand-300">
                        <ShoppingBagIcon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-brand-400">
                          {activeConvProduct.fromUrl ? "Enquiring About" : "Associated Listing"}
                        </p>
                        <p className="truncate font-semibold text-white">
                          {activeConvProduct.title}
                          {activeConvProduct.price ? ` · ${activeConvProduct.price}` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {activeConvProduct.url && (
                        <Link
                          href={activeConvProduct.url}
                          className="rounded-lg border border-brand-500/35 bg-forest-950/70 px-2.5 py-1 text-[11px] font-semibold text-brand-300 transition hover:bg-brand-600/20 hover:text-white"
                        >
                          View Product
                        </Link>
                      )}
                      {activeConvProduct.fromUrl && enquiryContext && (
                        <button
                          type="button"
                          onClick={() => setEnquiryContext(null)}
                          aria-label="Dismiss listing context"
                          className="rounded-lg p-1 text-slate-400 transition hover:bg-white/[0.08] hover:text-white"
                        >
                          <CloseIcon className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Clean Message History Thread */}
              <div className="relative flex min-h-0 flex-1 flex-col">
                <div
                  ref={threadListRef}
                  onScroll={(e) => {
                    const el = e.currentTarget;
                    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
                    setShowScrollDown(dist > 160);
                  }}
                  className="flex-1 space-y-2.5 overflow-y-auto overflow-x-hidden overscroll-contain px-3.5 py-4 sm:px-5"
                >
                {currentConversation.messages.length === 0 ? (
                  <div className="mx-auto my-10 max-w-xs rounded-2xl border border-white/[0.08] bg-forest-900/90 p-5 text-center">
                    <p className="text-xs font-semibold text-white">
                      Say hello to {currentConversation.name}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                      Your chat history with @{currentConversation.username} will
                      appear here.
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

                    const isDeleted =
                      Boolean(msg.is_deleted) ||
                      msg.body === "🚫 This message was deleted";
                    const isMissedCall =
                      !isDeleted &&
                      !msg.attachment_url &&
                      typeof msg.body === "string" &&
                      /^📞\s*Missed\s+(voice|video)\s+call/i.test(msg.body);
                    const canEdit =
                      isMe &&
                      !isDeleted &&
                      !isMissedCall &&
                      !msg.attachment_url &&
                      !msg._optimistic &&
                      isWithinEditWindow(msg.created_at);
                    const canCopy =
                      !isDeleted &&
                      !isMissedCall &&
                      Boolean(msg.body) &&
                      !isPlaceholderBody(msg);
                    const canReply = !isDeleted && !msg._optimistic;
                    const menuOpen = openMenuId === msg.id;
                    const swipeOffset = swipeState.id === msg.id ? swipeState.offset : 0;

                    const menuPosClass = idx < 2 ? "top-8" : "bottom-8";

                    const renderMenuItems = (alignClass) => (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className={`pop-in absolute ${menuPosClass} z-30 w-44 rounded-xl border border-white/[0.14] bg-[#0b140c] p-1 text-xs shadow-2xl ${alignClass}`}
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
                        {!isDeleted && !isMissedCall && !msg.is_view_once && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              setForwardItems([msg]);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-slate-200 hover:bg-white/[0.07]"
                          >
                            <span>↪</span>
                            <span>Forward</span>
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
                        {canCopy && (
                          <button
                            type="button"
                            onClick={() => handleCopyMessage(msg)}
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
                    );

                    return (
                      <div
                        key={msg.id}
                        id={`chat-msg-${msg.id}`}
                        className="space-y-2.5"
                      >
                        {showDateDivider && (
                          <div className="flex justify-center py-1">
                            <span className="rounded-full border border-white/[0.08] bg-forest-900/90 px-3 py-0.5 text-[10px] font-medium text-slate-400">
                              {formatDayLabel(msg.created_at)}
                            </span>
                          </div>
                        )}

                        <div
                          onClick={(e) => {
                            if (selectionMode && !msg._optimistic) {
                              e.stopPropagation();
                              toggleSelectMsg(msg.id);
                            }
                          }}
                          onPointerDown={(e) => {
                            if (selectionMode) return;
                            handleBubblePointerDown(e, msg, canReply);
                          }}
                          onPointerMove={handleBubblePointerMove}
                          onPointerUp={handleBubblePointerEnd}
                          onPointerCancel={handleBubblePointerEnd}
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
                              ? "bg-brand-600/20 ring-1 ring-brand-500/40"
                              : ""
                          } ${isMe ? "justify-end" : "justify-start"}`}
                        >
                          {selectionMode && !msg._optimistic && (
                            <span
                              className={`mr-1 flex h-5 w-5 shrink-0 items-center justify-center self-center rounded-full border text-[10px] font-bold transition ${
                                selectedMsgIds.has(msg.id)
                                  ? "border-brand-400 bg-brand-600 text-white"
                                  : "border-white/30 bg-black/20 text-transparent"
                              }`}
                            >
                              ✓
                            </span>
                          )}
                          {/* Swipe-Right Reply Visual Cue */}
                          {swipeOffset > 6 && (
                            <div
                              aria-hidden="true"
                              style={{
                                opacity: Math.min(1, swipeOffset / 46),
                                transform: `scale(${0.75 + Math.min(1, swipeOffset / 46) * 0.25})`,
                              }}
                              className="pointer-events-none absolute left-1 top-1/2 z-0 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-brand-400/50 bg-brand-600/25 text-xs font-bold text-brand-300"
                            >
                              ↩
                            </div>
                          )}

                          {/* Action trigger for my messages (left side of bubble) */}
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
                            className={`max-w-[82%] rounded-2xl px-3.5 py-2 shadow-sm transition sm:max-w-[72%] ${
                              swipeOffset > 0 ? "transition-none" : ""
                            } ${
                              highlightedMsgId === msg.id
                                ? "ring-2 ring-brand-400"
                                : ""
                            } ${
                              isDeleted
                                ? "border border-white/[0.08] bg-forest-900/70 text-slate-400"
                                : isMe
                                ? "rounded-br-sm bg-brand-600 text-white"
                                : "rounded-bl-sm border border-white/[0.08] bg-forest-900 text-slate-100"
                            }`}
                          >
                            {/* Quoted Reply Preview */}
                            {!isDeleted && msg.reply_to_body && (
                              <button
                                type="button"
                                onClick={() => jumpToMessage(msg.reply_to_id)}
                                className={`mb-1.5 block w-full rounded-lg border-l-2 px-2.5 py-1.5 text-left text-[11px] transition ${
                                  isMe
                                    ? "border-white/80 bg-black/20 hover:bg-black/30"
                                    : "border-brand-400 bg-white/[0.05] hover:bg-white/[0.08]"
                                }`}
                              >
                                <span
                                  className={`block truncate font-semibold ${
                                    isMe ? "text-emerald-100" : "text-brand-300"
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
                                {isMe
                                  ? "🚫 You deleted this message"
                                  : "🚫 This message was deleted"}
                              </p>
                            ) : (
                              <>
                                <MessageAttachment
                                  msg={msg}
                                  isMe={isMe}
                                  onViewOnceOpened={handleViewOnceOpened}
                                />
                                {!isPlaceholderBody(msg) &&
                                  (() => {
                                    const missedMatch =
                                      !msg.attachment_url &&
                                      typeof msg.body === "string" &&
                                      msg.body.match(
                                        /^📞\s*Missed\s+(voice|video)\s+call/i
                                      );
                                    if (missedMatch) {
                                      const isMissedVideo =
                                        missedMatch[1].toLowerCase() === "video";
                                      return (
                                        <button
                                          type="button"
                                          onClick={() => handleCall(isMissedVideo)}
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
                                                <rect
                                                  x="1"
                                                  y="5"
                                                  width="15"
                                                  height="14"
                                                  rx="2"
                                                  ry="2"
                                                />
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
                                              Missed{" "}
                                              {isMissedVideo ? "video" : "voice"} call
                                            </span>
                                            <span
                                              className={`block text-[11px] ${
                                                isMe
                                                  ? "text-white/80"
                                                  : "text-brand-300 group-hover:underline"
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
                                {msg._optimistic
                                  ? "Sending…"
                                  : formatBubbleTime(msg.created_at)}
                              </span>
                              {isMe && !isDeleted && !msg._optimistic && (
                                <SeenEye read={Boolean(msg.is_read)} />
                              )}
                            </div>
                          </div>

                          {/* Action trigger for incoming messages (right side of bubble) */}
                          {!isMe && (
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

                          {/* Action menu anchored to full-width message row so it never overflows on short/wide messages */}
                          {menuOpen && renderMenuItems(isMe ? "right-2" : "left-2")}
                        </div>
                      </div>
                    );
                  })
                )}
                {!currentConversation.isSelf &&
                  typingPeers.has(
                    normalizeUsername(currentConversation.username)
                  ) && (
                    <div className="flex justify-start pt-1">
                      <div className="inline-flex items-center rounded-2xl rounded-bl-sm border border-white/[0.08] bg-forest-900 px-3.5 py-2.5 shadow-sm">
                        <TypingDots />
                      </div>
                    </div>
                  )}
                <div ref={threadEndRef} />
                </div>
                {showScrollDown && (
                  <button
                    type="button"
                    onClick={() =>
                      threadEndRef.current?.scrollIntoView({ behavior: "smooth" })
                    }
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

              {/* Pending Photo / Video Preview with WhatsApp-Style View Once Toggle */}
              {pendingPhoto && (
                <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-white/[0.08] bg-forest-900/95 px-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {pendingPhoto.kind === "video" ? (
                      <video
                        src={pendingPhoto.previewUrl}
                        muted
                        playsInline
                        className="h-12 w-12 shrink-0 rounded-lg border border-white/15 bg-black object-cover"
                      />
                    ) : (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={pendingPhoto.previewUrl}
                        alt="Selected photo preview"
                        className="h-12 w-12 shrink-0 rounded-lg border border-white/15 object-cover"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-white">
                        {pendingPhoto.viewOnce
                          ? pendingPhoto.kind === "video"
                            ? "View once video"
                            : "View once photo"
                          : "Ready to send"}
                      </p>
                      <p className="truncate text-[11px] text-slate-400">
                        {pendingPhoto.viewOnce
                          ? "Disappears after recipient opens it once"
                          : `Tap ① to make this a view-once ${
                              pendingPhoto.kind === "video" ? "video" : "photo"
                            }`}
                      </p>
                    </div>
                  </div>
                  <div className="ml-auto flex shrink-0 items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPendingPhoto((p) =>
                          p ? { ...p, viewOnce: !p.viewOnce } : null
                        )
                      }
                      aria-label="Toggle view once"
                      aria-pressed={pendingPhoto.viewOnce}
                      title="Toggle View Once"
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition active:scale-95 ${
                        pendingPhoto.viewOnce
                          ? "bg-brand-600 text-white ring-1 ring-brand-400"
                          : "border border-white/15 bg-white/[0.05] text-slate-200 hover:bg-white/[0.1]"
                      }`}
                    >
                      <span className="flex h-5 w-5 items-center justify-center rounded-full border border-current text-[11px] font-bold">
                        1
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingPhoto(null)}
                      className="rounded-lg px-2.5 py-1.5 text-xs text-slate-400 hover:bg-white/[0.06] hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSendPendingPhoto}
                      disabled={uploading}
                      className="btn-primary px-3.5 py-1.5"
                    >
                      {uploading ? "Sending…" : "Send"}
                    </button>
                  </div>
                </div>
              )}

              {/* Replying-To / Editing Preview Bar above Composer */}
              {(replyingTo || editingMsg) && (
                <div className="flex items-center justify-between gap-2.5 border-t border-white/[0.08] bg-forest-900/95 px-3.5 py-2 text-xs">
                  <div className="min-w-0 flex-1 border-l-2 border-brand-400 pl-2.5">
                    <p className="text-[11px] font-semibold text-brand-300">
                      {editingMsg
                        ? "Editing message"
                        : `Replying to ${replyingTo.sender}`}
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

              {/* Quick Emoji Picker Tray */}
              {showEmojis && (
                <div className="flex flex-wrap items-center gap-1.5 border-t border-white/[0.08] bg-forest-900/95 px-3 py-2">
                  {QUICK_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleInsertEmoji(emoji)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-base transition hover:bg-white/[0.08] active:scale-95"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}

              {/* WhatsApp / Messenger Composer Bar with Emoji, Attach, Camera & Mic/Send Icons */}
              {isCurrentPeerBlocked ? (
                <div className="flex items-center justify-between gap-3 border-t border-white/[0.08] bg-forest-900/95 px-4 py-3 text-xs">
                  <p className="text-slate-300">
                    You blocked{" "}
                    <span className="font-semibold text-white">
                      {currentConversation.name}
                    </span>
                    . Unblock to send messages or call.
                  </p>
                  <button
                    type="button"
                    onClick={handleToggleBlockPeer}
                    className="shrink-0 rounded-xl border border-emerald-500/40 bg-emerald-600/20 px-3 py-1.5 font-semibold text-emerald-200 transition hover:bg-emerald-600/30"
                  >
                    Unblock
                  </button>
                </div>
              ) : (
              <form
                onSubmit={handleSend}
                className="flex items-end gap-1.5 border-t border-white/[0.08] bg-forest-900/95 px-2.5 py-2.5 sm:gap-2 sm:px-3.5"
              >
                {/* Emoji Button */}
                <button
                  type="button"
                  onClick={() => setShowEmojis((v) => !v)}
                  aria-label="Insert emoji"
                  title="Emoji"
                  className={`flex h-10 w-9 shrink-0 items-center justify-center rounded-full transition ${
                    showEmojis
                      ? "bg-brand-600/20 text-brand-300"
                      : "text-slate-400 hover:bg-white/[0.06] hover:text-white"
                  }`}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-5 w-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <path d="M8 14s1.5 2 4 2 4-2 4-2" />
                    <line x1="9" y1="9" x2="9.01" y2="9" />
                    <line x1="15" y1="9" x2="15.01" y2="9" />
                  </svg>
                </button>

                {/* Hidden pickers for attachments and photos */}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,video/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip"
                  onChange={(e) => handlePickedFile(e)}
                  className="sr-only"
                  tabIndex={-1}
                />
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => handlePickedFile(e)}
                  className="sr-only"
                  tabIndex={-1}
                />

                {/* Recording bar (replaces the text box while recording a voice note) */}
                {recorder.recording && (
                  <div className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5">
                    <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-rose-500" />
                    <span className="text-sm font-semibold tabular-nums text-white">
                      {Math.floor(recorder.seconds / 60)}:
                      {String(recorder.seconds % 60).padStart(2, "0")}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-xs text-rose-200">
                      Recording… tap the red button to send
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

                {/* Rounded Pill Input with Attach & Camera icons inside */}
                <div
                  className={`${
                    recorder.recording ? "hidden" : "flex"
                  } min-w-0 flex-1 items-end rounded-2xl border border-white/[0.1] bg-forest-950 px-3 py-1.5 focus-within:border-brand-500`}
                >
                  <textarea
                    ref={inputRef}
                    rows={1}
                    maxLength={1000}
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
                        if (threadListRef.current) {
                          threadListRef.current.scrollTop =
                            threadListRef.current.scrollHeight;
                        }
                      }, 180);
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder="Message"
                    className="max-h-24 min-h-[28px] flex-1 resize-none bg-transparent py-1 text-xs text-white placeholder-slate-400 focus:outline-none sm:text-sm"
                  />
                  <div className="ml-1 flex shrink-0 items-center gap-0.5 pb-0.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploading || recorder.recording}
                      aria-label="Attach file"
                      title="Attach"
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

                {/* Send / Mic Button */}
                {draft.trim() ? (
                  <button
                    type="submit"
                    disabled={sending}
                    aria-label="Send message"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white shadow-md shadow-brand-950/40 transition hover:bg-brand-700 active:scale-95 disabled:opacity-40"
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
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white shadow-md shadow-brand-950/40 transition active:scale-95 disabled:opacity-40 ${
                      recorder.recording
                        ? "animate-pulse bg-rose-600 hover:bg-rose-500"
                        : "bg-brand-600 hover:bg-brand-700"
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
            </>
          ) : (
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

      {/* WhatsApp-style Camera & Gallery Capture Modal */}
      {cameraOpen && (
        <ChatCameraModal
          onClose={() => setCameraOpen(false)}
          onSendItems={handleSendCameraItems}
        />
      )}

      {/* Tap-to-View Profile Picture Modal */}
      {avatarPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${avatarPreview.name}'s profile picture`}
          onClick={() => setAvatarPreview(null)}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="pop-in w-full max-w-sm overflow-hidden rounded-2xl border border-white/[0.12] bg-forest-900 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">
                  {avatarPreview.name}
                </p>
                <p className="truncate text-[11px] text-brand-400">
                  @{avatarPreview.username}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAvatarPreview(null)}
                aria-label="Close profile picture"
                className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition hover:bg-white/[0.08] hover:text-white"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-black/50 p-3">
              <img
                src={avatarPreview.url}
                alt={avatarPreview.name}
                className="mx-auto max-h-[65vh] w-full rounded-xl object-contain"
              />
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-white/[0.08] px-4 py-2.5">
              <Link
                href={`/people/${avatarPreview.username}`}
                onClick={() => setAvatarPreview(null)}
                className="btn-primary px-4 py-1.5 text-xs"
              >
                View Full Profile
              </Link>
            </div>
          </div>
        </div>
      )}
      {forwardItems && (
        <ForwardModal
          items={forwardItems}
          targets={conversations
            .filter((c) => !c.isSelf)
            .map((c) => ({
              key: c.username.toLowerCase(),
              username: c.username,
              name: c.name,
              avatar_url: avatarMap[c.username?.toLowerCase()]?.avatar_url || null,
            }))}
          allowCustomUsername
          accent="brand"
          onClose={() => setForwardItems(null)}
          onConfirm={handleForwardConfirm}
        />
      )}
      {reportModalOpen && currentConversation && (
        <ReportUserModal
          targetName={currentConversation.name}
          onClose={() => setReportModalOpen(false)}
          onSubmit={async ({ reason, details }) => {
            const { error } = await reportChatUser({
              reporterId: user?.id,
              targetUsername: currentConversation.username,
              targetName: currentConversation.name,
              reason,
              details,
            });
            if (error) {
              showToast(error);
              return { error };
            }
            const convMsgs = currentConversation.messages || [];
            if (user?.id && convMsgs.length > 0) {
              const idsToHide = convMsgs.map((m) => m.id).filter(Boolean);
              setHiddenMsgIds((prev) => {
                const next = new Set(prev);
                idsToHide.forEach((id) => next.add(id));
                try {
                  window.localStorage.setItem(
                    `mouau_hidden_msgs_${user.id}`,
                    JSON.stringify(Array.from(next))
                  );
                } catch {}
                return next;
              });
              Promise.allSettled(
                convMsgs.map((m) =>
                  deleteMessageForMe(m.id, user.id, m.sender_id === user.id)
                )
              );
            }
            setActivePeer(null);
            setReportModalOpen(false);
            showToast("Report submitted. User removed from your chats.");
            return {};
          }}
        />
      )}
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
