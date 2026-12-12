"use client";

import { normalizeUsername } from "@/lib/utils/auth";
import {
  MessageSquareIcon,
  SearchIcon,
  ShoppingBagIcon,
} from "@/components/ui/Icons";

export function ChatConversationList({
  activePeer,
  setActivePeer,
  searchTerm,
  setSearchTerm,
  chatFilter,
  setChatFilter,
  conversations,
  filteredConversations,
  totalUnread,
  loading,
  userId,
  avatarMap,
  onlineUsernames,
  typingPeers,
  enquiryContext,
  setShowNewChat,
  ChatAvatar,
  TypingDots,
  SeenEye,
  formatShortTime,
  extractConversationProduct,
}) {
  return (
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
              const lastIsMe = conv.lastMessage?.sender_id === userId;
              const convProduct = extractConversationProduct(
                conv,
                enquiryContext,
                activePeer?.username
              );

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
                      online={
                        !conv.isSelf &&
                        onlineUsernames.has(normalizeUsername(conv.username))
                      }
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

                      {convProduct && (
                        <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] font-medium text-brand-300">
                          <ShoppingBagIcon className="h-3 w-3 shrink-0" />
                          <span className="truncate">{convProduct.title}</span>
                        </p>
                      )}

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
  );
}
