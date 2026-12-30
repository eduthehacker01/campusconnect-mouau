"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { usePresence } from "@/components/auth/PresenceProvider";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  fetchDirectMessages,
  sendDirectMessage,
  editDirectMessage,
  deleteMessageForEveryone,
  deleteMessageForMe,
  reactToMessage,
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
import dynamic from "next/dynamic";
import { ChatConversationList } from "@/components/chat/ChatConversationList";
import { ChatHeader } from "@/components/chat/ChatHeader";
import { ChatMessageList } from "@/components/chat/ChatMessageList";
import { ChatMessageInput } from "@/components/chat/ChatMessageInput";
import { applyReactionToggle, normalizeReactionsMap } from "@/components/chat/MessageReactionBar";

const ChatCameraModal = dynamic(
  () => import("@/components/chat/ChatCameraModal").then((m) => m.ChatCameraModal),
  { ssr: false }
);
const ForwardModal = dynamic(
  () => import("@/components/chat/ForwardModal").then((m) => m.ForwardModal),
  { ssr: false }
);
const ReportUserModal = dynamic(
  () => import("@/components/ui/ReportUserModal").then((m) => m.ReportUserModal),
  { ssr: false }
);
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

function extractConversationProduct(
  conv,
  enquiryContext,
  activePeerUsername,
  dismissedListingMap = {}
) {
  const convKey = normalizeUsername(conv?.username || "");
  if (
    enquiryContext?.itemTitle &&
    (!enquiryContext.recipientTo ||
      normalizeUsername(enquiryContext.recipientTo) === convKey)
  ) {
    return {
      title: enquiryContext.itemTitle,
      price: enquiryContext.itemPrice || "",
      url: enquiryContext.itemUrl || "",
      fromUrl: true,
    };
  }
  const dismissedEntry = dismissedListingMap?.[convKey];
  const dismissedIds = new Set(
    Array.isArray(dismissedEntry?.ids) ? dismissedEntry.ids : []
  );
  const dismissedAtMs =
    typeof dismissedEntry === "number"
      ? dismissedEntry
      : Number(dismissedEntry?.atMs || 0);
  const msgs = conv?.messages || [];
  let latestMatch = null;
  let latestMatchMs = -1;
  for (let i = 0; i < msgs.length; i++) {
    const body = msgs[i]?.body || "";
    const match = body.match(
      /enquiring about "([^"]+)"(?:\s*\((₦[\d,]+)\))? on MOUAU Connect(?:\s*\((\/marketplace\/[a-z0-9-]+)\))?/i
    );
    if (match) {
      const msgId = msgs[i]?.id || "";
      const msgMs = Date.parse(msgs[i]?.created_at || "") || 0;
      if (msgId && dismissedIds.has(msgId)) continue;
      if (dismissedIds.size === 0 && dismissedAtMs > 0 && msgMs <= dismissedAtMs) {
        continue;
      }
      if (msgMs >= latestMatchMs) {
        latestMatchMs = msgMs;
        latestMatch = {
          title: match[1],
          price: match[2] || "",
          url: match[3] || "",
          fromUrl: false,
          messageId: msgId,
          messageCreatedAtMs: msgMs,
        };
      }
    }
  }
  if (latestMatch) {
    return latestMatch;
  }
  if (
    enquiryContext?.itemTitle &&
    activePeerUsername &&
    normalizeUsername(activePeerUsername) === convKey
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

  // Per-conversation permanently dismissed listing banner map (peerUsername -> timestamp ms)
  const [dismissedListingMap, setDismissedListingMap] = useState({});

  useEffect(() => {
    if (!user?.id || typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(`mouau_dismissed_conv_listing_${user.id}`);
      const parsed = raw ? JSON.parse(raw) : {};
      if (parsed && typeof parsed === "object") {
        setDismissedListingMap(parsed);
      }
    } catch {}
  }, [user?.id]);

  const handleDismissProductBanner = () => {
    const peerKey = normalizeUsername(
      currentConversation?.username || enquiryContext?.recipientTo || ""
    );
    const msgs = currentConversation?.messages || [];
    const enquiryIds = [];
    let maxMsgMs = 0;
    for (const m of msgs) {
      const body = m?.body || "";
      if (/enquiring about "([^"]+)"/i.test(body)) {
        if (m?.id) enquiryIds.push(m.id);
        const ms = Date.parse(m?.created_at || "") || 0;
        if (ms > maxMsgMs) maxMsgMs = ms;
      }
    }
    if (peerKey) {
      setDismissedListingMap((prev) => {
        const prevEntry = prev?.[peerKey];
        const prevIds = Array.isArray(prevEntry?.ids) ? prevEntry.ids : [];
        const mergedIds = Array.from(new Set([...prevIds, ...enquiryIds]));
        const next = {
          ...prev,
          [peerKey]: {
            ids: mergedIds,
            atMs: maxMsgMs || Date.now(),
          },
        };
        if (user?.id && typeof window !== "undefined") {
          try {
            window.localStorage.setItem(
              `mouau_dismissed_conv_listing_${user.id}`,
              JSON.stringify(next)
            );
          } catch {}
        }
        return next;
      });
    }
    setEnquiryContext(null);
    if (
      searchParams.get("itemTitle") ||
      searchParams.get("itemPrice") ||
      searchParams.get("itemUrl")
    ) {
      const cleanParams = new URLSearchParams();
      if (activePeer?.username || searchParams.get("to")) {
        cleanParams.set("to", activePeer?.username || searchParams.get("to") || "");
      }
      if (fromParam) cleanParams.set("from", fromParam);
      const qs = cleanParams.toString();
      router.replace(qs ? `/dashboard/messages?${qs}` : "/dashboard/messages", {
        scroll: false,
      });
    }
  };

  const resolveConvProduct = useMemo(
    () => (conv, eqCtx, peerNameArg) =>
      extractConversationProduct(conv, eqCtx, peerNameArg, dismissedListingMap),
    [dismissedListingMap]
  );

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
          .then(async ({ data }) => {
            if (!active) return;
            let resolved = data;
            if (!resolved?.username) {
              try {
                const res = await fetch(
                  `/api/people/lookup?mode=resolve&ids=${encodeURIComponent(sellerId)}`,
                  { cache: "no-store" }
                );
                if (res.ok) {
                  const json = await res.json();
                  if (json?.profiles?.[0]) resolved = json.profiles[0];
                }
              } catch {}
            }
            if (!active) return;
            const resolvedUser = normalizeUsername(resolved?.username || "");
            setActivePeer({
              id: sellerId,
              username: resolvedUser || sellerId,
              name: name || resolved?.full_name || "Seller",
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
        const starter = `Hi ${greetingTarget}, I'm enquiring about "${itemTitle}"${pricePart} on MOUAU Connect. Is it still available?`;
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

  const refreshMessagesRef = useRef(null);

  // Initial load + fast visible-tab polling & Realtime wakeup
  const loadMessages = async () => {
    if (!user?.id) return;
    try {
      const rows = await fetchDirectMessages(user.id);
      let cachedMap = {};
      try {
        cachedMap = JSON.parse(window.localStorage.getItem(`mouau_dm_reactions_${user.id}`) || "{}");
      } catch {}
      setMessages(
        rows.map((m) =>
          cachedMap[m.id] && (!m.reactions || Object.keys(m.reactions).length === 0)
            ? { ...m, reactions: cachedMap[m.id] }
            : m
        )
      );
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
        let cachedMap = {};
        try {
          cachedMap = JSON.parse(window.localStorage.getItem(`mouau_dm_reactions_${user.id}`) || "{}");
        } catch {}
        setMessages(
          rows.map((m) =>
            cachedMap[m.id] && (!m.reactions || Object.keys(m.reactions).length === 0)
              ? { ...m, reactions: cachedMap[m.id] }
              : m
          )
        );
        setLoadError("");
      } catch {
        if (!mounted) return;
        setLoadError("Unable to refresh messages right now.");
      } finally {
        if (mounted) setLoading(false);
      }
    };

    load();
    refreshMessagesRef.current = load;
    fetchBlockedChatUsernames(user.id).then((list) => {
      if (mounted) {
        setBlockedUsernames(new Set((list || []).map((u) => normalizeUsername(u))));
      }
    });
    const interval = setInterval(() => {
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
    let dmChannel = null;
    if (supabase) {
      dmChannel = supabase
        .channel(`dm-live:${user.id}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "direct_messages",
            filter: `recipient_id=eq.${user.id}`,
          },
          () => {
            load();
          }
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "direct_messages",
            filter: `sender_id=eq.${user.id}`,
          },
          () => {
            load();
          }
        )
        .subscribe();
    }

    return () => {
      mounted = false;
      refreshMessagesRef.current = null;
      clearInterval(interval);
      window.removeEventListener("focus", handleWake);
      document.removeEventListener("visibilitychange", handleWake);
      if (dmChannel && supabase) supabase.removeChannel(dmChannel);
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

    channel.on("broadcast", { event: "reaction" }, ({ payload }) => {
      const msgId = payload?.messageId;
      const to = normalizeUsername(payload?.to || "");
      if (!msgId || (to && to !== myUsername)) return;
      const nextMap = normalizeReactionsMap(payload?.reactions);
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, reactions: nextMap } : m))
      );
      try {
        const key = `mouau_dm_reactions_${user?.id}`;
        const cur = JSON.parse(window.localStorage.getItem(key) || "{}");
        cur[msgId] = nextMap;
        window.localStorage.setItem(key, JSON.stringify(cur));
      } catch {}
    });

    channel.on("broadcast", { event: "dm_new" }, ({ payload }) => {
      const to = normalizeUsername(payload?.to || "");
      const matchesRecipient =
        (payload?.to_id && user?.id && payload.to_id === user.id) ||
        (to && to === myUsername) ||
        (payload?.from_id && user?.id && payload.from_id === user.id);
      if (!matchesRecipient) return;

      const from = normalizeUsername(payload?.from || "");
      if (from) {
        const existingTimer = typingTimersRef.current.get(from);
        if (existingTimer) clearTimeout(existingTimer);
        typingTimersRef.current.delete(from);
        setTypingPeers((prev) => {
          if (!prev.has(from)) return prev;
          const next = new Set(prev);
          next.delete(from);
          return next;
        });
      }

      if (payload?.message?.id) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === payload.message.id)) return prev;
          return [payload.message, ...prev];
        });
      }
      refreshMessagesRef.current?.();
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

  const handleToggleReaction = async (msg, emoji) => {
    if (!user?.id || !msg?.id || msg._optimistic) return;
    const prevReactions = normalizeReactionsMap(msg.reactions);
    const optimisticReactions = applyReactionToggle(prevReactions, user.id, emoji);

    setMessages((prev) =>
      prev.map((m) =>
        m.id === msg.id ? { ...m, reactions: optimisticReactions } : m
      )
    );
    try {
      const key = `mouau_dm_reactions_${user.id}`;
      const cur = JSON.parse(window.localStorage.getItem(key) || "{}");
      cur[msg.id] = optimisticReactions;
      window.localStorage.setItem(key, JSON.stringify(cur));
    } catch {}

    const peerTo = normalizeUsername(currentConversation?.username || "");
    if (typingChannelRef.current && peerTo && !currentConversation?.isSelf) {
      typingChannelRef.current.send({
        type: "broadcast",
        event: "reaction",
        payload: {
          messageId: msg.id,
          reactions: optimisticReactions,
          from: myUsername,
          to: peerTo,
        },
      });
    }

    const { reactions: saved, error } = await reactToMessage({
      messageId: msg.id,
      userId: user.id,
      emoji,
      currentReactions: prevReactions,
      table: "direct_messages",
    });

    if (error) {
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, reactions: prevReactions } : m))
      );
      showToast(error);
      return;
    }

    if (saved) {
      const cleanSaved = normalizeReactionsMap(saved);
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, reactions: cleanSaved } : m))
      );
    }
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
        className={`items-center justify-between gap-2.5 ${
          activePeer ? "hidden lg:flex" : "flex"
        }`}
      >
        <div className="min-w-0">
          <p className="truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-brand-400 sm:text-[11px]">
            MOUAU Messenger
          </p>
          <div className="mt-0.5 flex items-center gap-2">
            <h1 className="truncate text-xl font-bold tracking-tight text-white sm:text-2xl">
              Chats
            </h1>
            {totalUnread > 0 && (
              <span
                aria-label={`${totalUnread} unread`}
                className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-brand-600 px-1.5 text-[11px] font-bold text-white"
              >
                {totalUnread}
              </span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/dashboard/account"
            aria-label="Chat & Privacy Settings"
            title="Settings (Online Status & Privacy)"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-slate-300 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </Link>
          <button
            type="button"
            onClick={() => setShowNewChat((v) => !v)}
            className="btn-primary shrink-0 whitespace-nowrap px-3 py-2 text-xs sm:px-3.5"
          >
            <PlusIcon className="h-3.5 w-3.5 shrink-0" />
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
        <ChatConversationList
          activePeer={activePeer}
          setActivePeer={setActivePeer}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          chatFilter={chatFilter}
          setChatFilter={setChatFilter}
          conversations={conversations}
          filteredConversations={filteredConversations}
          totalUnread={totalUnread}
          loading={loading}
          userId={user?.id}
          avatarMap={avatarMap}
          onlineUsernames={onlineUsernames}
          typingPeers={typingPeers}
          enquiryContext={enquiryContext}
          setShowNewChat={setShowNewChat}
          ChatAvatar={ChatAvatar}
          TypingDots={TypingDots}
          SeenEye={SeenEye}
          formatShortTime={formatShortTime}
          extractConversationProduct={resolveConvProduct}
        />

        {/* RIGHT PANE: Active WhatsApp / Messenger Chat */}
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
              <ChatHeader
                currentConversation={currentConversation}
                selectionMode={selectionMode}
                selectedMsgIds={selectedMsgIds}
                setSelectedMsgIds={setSelectedMsgIds}
                canBulkForward={canBulkForward}
                selectedMessages={selectedMessages}
                setForwardItems={setForwardItems}
                canBulkDeleteEveryone={canBulkDeleteEveryone}
                handleBulkDeleteForEveryone={handleBulkDeleteForEveryone}
                handleBulkDeleteForMe={handleBulkDeleteForMe}
                handleCloseConversation={handleCloseConversation}
                avatarMap={avatarMap}
                setAvatarPreview={setAvatarPreview}
                onlineUsernames={onlineUsernames}
                isCurrentPeerBlocked={isCurrentPeerBlocked}
                handleCall={handleCall}
                headerMenuOpen={headerMenuOpen}
                setHeaderMenuOpen={setHeaderMenuOpen}
                handleToggleBlockPeer={handleToggleBlockPeer}
                setReportModalOpen={setReportModalOpen}
                enquiryContext={enquiryContext}
                setEnquiryContext={setEnquiryContext}
                onDismissProductBanner={handleDismissProductBanner}
                activePeer={activePeer}
                ChatAvatar={ChatAvatar}
                extractConversationProduct={resolveConvProduct}
              />

              <ChatMessageList
                currentConversation={currentConversation}
                userId={user?.id}
                threadListRef={threadListRef}
                threadEndRef={threadEndRef}
                showScrollDown={showScrollDown}
                setShowScrollDown={setShowScrollDown}
                openMenuId={openMenuId}
                setOpenMenuId={setOpenMenuId}
                openActionsMenu={openActionsMenu}
                swipeState={swipeState}
                selectionMode={selectionMode}
                selectedMsgIds={selectedMsgIds}
                toggleSelectMsg={toggleSelectMsg}
                highlightedMsgId={highlightedMsgId}
                typingPeers={typingPeers}
                handleBubblePointerDown={handleBubblePointerDown}
                handleBubblePointerMove={handleBubblePointerMove}
                handleBubblePointerEnd={handleBubblePointerEnd}
                handleStartReply={handleStartReply}
                setForwardItems={setForwardItems}
                handleCopyMessage={handleCopyMessage}
                handleStartEdit={handleStartEdit}
                handleDeleteForEveryone={handleDeleteForEveryone}
                handleDeleteForMe={handleDeleteForMe}
                handleToggleReaction={handleToggleReaction}
                jumpToMessage={jumpToMessage}
                handleViewOnceOpened={handleViewOnceOpened}
                handleCall={handleCall}
                isWithinEditWindow={isWithinEditWindow}
                isPlaceholderBody={isPlaceholderBody}
                formatDayLabel={formatDayLabel}
                formatBubbleTime={formatBubbleTime}
                SeenEye={SeenEye}
                TypingDots={TypingDots}
              />

              <ChatMessageInput
                currentConversation={currentConversation}
                sendError={sendError}
                pendingPhoto={pendingPhoto}
                setPendingPhoto={setPendingPhoto}
                handleSendPendingPhoto={handleSendPendingPhoto}
                uploading={uploading}
                replyingTo={replyingTo}
                setReplyingTo={setReplyingTo}
                editingMsg={editingMsg}
                setEditingMsg={setEditingMsg}
                draft={draft}
                setDraft={setDraft}
                showEmojis={showEmojis}
                setShowEmojis={setShowEmojis}
                quickEmojis={QUICK_EMOJIS}
                handleInsertEmoji={handleInsertEmoji}
                isCurrentPeerBlocked={isCurrentPeerBlocked}
                handleToggleBlockPeer={handleToggleBlockPeer}
                handleSend={handleSend}
                fileInputRef={fileInputRef}
                photoInputRef={photoInputRef}
                handlePickedFile={handlePickedFile}
                recorder={recorder}
                inputRef={inputRef}
                emitTyping={emitTyping}
                syncMobileChatViewport={syncMobileChatViewport}
                threadListRef={threadListRef}
                handleKeyDown={handleKeyDown}
                setCameraOpen={setCameraOpen}
                sending={sending}
                handleMicToggle={handleMicToggle}
              />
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
                href={`/people/${encodeURIComponent(
                  avatarPreview.username || ""
                )}?from=chat&peer=${encodeURIComponent(
                  avatarPreview.username || ""
                )}`}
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
