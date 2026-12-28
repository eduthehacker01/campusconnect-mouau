"use client";

import Link from "next/link";
import { normalizeUsername } from "@/lib/utils/auth";
import { CloseIcon, ShoppingBagIcon } from "@/components/ui/Icons";

export function ChatHeader({
  currentConversation,
  selectionMode,
  selectedMsgIds,
  setSelectedMsgIds,
  canBulkForward,
  selectedMessages,
  setForwardItems,
  canBulkDeleteEveryone,
  handleBulkDeleteForEveryone,
  handleBulkDeleteForMe,
  handleCloseConversation,
  avatarMap,
  setAvatarPreview,
  onlineUsernames,
  isCurrentPeerBlocked,
  handleCall,
  headerMenuOpen,
  setHeaderMenuOpen,
  handleToggleBlockPeer,
  setReportModalOpen,
  enquiryContext,
  setEnquiryContext,
  onDismissProductBanner,
  activePeer,
  ChatAvatar,
  extractConversationProduct,
}) {
  const activeAvatarUrl =
    avatarMap[currentConversation.username?.toLowerCase()]?.avatar_url;
  const profileFromChatHref = `/people/${encodeURIComponent(
    currentConversation.username || ""
  )}?from=chat&peer=${encodeURIComponent(currentConversation.username || "")}`;
  const isOnline =
    !currentConversation.isSelf &&
    onlineUsernames.has(normalizeUsername(currentConversation.username));
  const activeConvProduct = extractConversationProduct(
    currentConversation,
    enquiryContext,
    activePeer?.username
  );

  return (
    <>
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
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.04] text-slate-200 transition hover:bg-white/[0.08] hover:text-white active:scale-95 lg:hidden"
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

            {activeAvatarUrl ? (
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
                  online={isOnline}
                />
              </button>
            ) : (
              <ChatAvatar
                url={null}
                name={currentConversation.name}
                sizeClass="h-9 w-9"
                online={isOnline}
              />
            )}

            <div className="min-w-0">
              <Link
                href={profileFromChatHref}
                className="block truncate text-sm font-semibold text-white hover:underline"
              >
                {currentConversation.name}
              </Link>
              <div className="flex items-center gap-1.5 truncate text-[11px]">
                <Link
                  href={profileFromChatHref}
                  className="truncate text-brand-400 hover:underline"
                >
                  @{currentConversation.username}
                </Link>
                {isOnline && (
                  <span className="shrink-0 font-medium text-emerald-400">
                    · Online
                  </span>
                )}
              </div>
            </div>
          </div>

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
                      href={profileFromChatHref}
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

      {activeConvProduct && (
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
            <button
              type="button"
              onClick={() => {
                if (onDismissProductBanner) {
                  onDismissProductBanner(activeConvProduct);
                } else {
                  setEnquiryContext?.(null);
                }
              }}
              aria-label="Dismiss listing context"
              title="Remove listing banner"
              className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-black/15 hover:text-white"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
