"use client";

import { initials } from "@/lib/utils/format";
import { CloseIcon, HeartIcon } from "@/components/ui/Icons";

export function DatingChatHeader({
  selectionMode,
  selectedCount,
  canBulkDeleteEveryone,
  onClearSelection,
  onBulkDeleteEveryone,
  onBulkDeleteForMe,
  peer,
  isPeerOnline,
  isBlocked,
  showMenu,
  onToggleMenu,
  onCloseMenu,
  onBack,
  onViewPeer,
  onCall,
  onUnmatch,
  canReport = false,
  onOpenReport,
  onToggleBlock,
}) {
  if (selectionMode) {
    return (
      <div className="relative flex shrink-0 items-center justify-between gap-2 border-b border-rose-400/30 bg-gradient-to-r from-forest-900 via-forest-900 to-rose-950/40 px-3.5 py-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClearSelection}
            aria-label="Cancel selection"
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-300 hover:bg-white/[0.08] hover:text-white"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
          <span className="text-sm font-semibold text-white">
            {selectedCount} selected
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {canBulkDeleteEveryone && (
            <button
              type="button"
              onClick={onBulkDeleteEveryone}
              className="rounded-xl bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-300 ring-1 ring-inset ring-rose-500/35 hover:bg-rose-500/25"
            >
              Delete all
            </button>
          )}
          <button
            type="button"
            onClick={onBulkDeleteForMe}
            className="rounded-xl bg-white/[0.08] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/[0.14]"
          >
            Delete for me
          </button>
        </div>
      </div>
    );
  }

  return (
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
          onClick={onViewPeer}
          aria-label={`View ${peer.display_name}'s profile`}
          title={`View ${peer.display_name}'s profile`}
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
            {isPeerOnline && (
              <p className="text-[11px] font-semibold text-pink-400">Online</p>
            )}
          </div>
        </button>
      </div>

      {/* Voice Call, Video Call & Safety Menu */}
      <div className="flex shrink-0 items-center gap-1">
        {!isBlocked && (
          <>
            <button
              type="button"
              onClick={() => onCall(false)}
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
              onClick={() => onCall(true)}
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
            onClick={onToggleMenu}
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
                  onCloseMenu();
                  onViewPeer();
                }}
                className="block w-full px-3.5 py-2 text-left text-xs text-slate-200 hover:bg-white/[0.06]"
              >
                View profile
              </button>
              <button
                type="button"
                onClick={onUnmatch}
                className="block w-full px-3.5 py-2 text-left text-xs text-amber-300 hover:bg-white/[0.06]"
              >
                Unmatch
              </button>
              {canReport && (
                <button
                  type="button"
                  onClick={() => {
                    onCloseMenu();
                    onOpenReport();
                  }}
                  className="block w-full px-3.5 py-2 text-left text-xs text-amber-300 hover:bg-amber-500/10"
                >
                  Report user
                </button>
              )}
              <button
                type="button"
                onClick={onToggleBlock}
                className="block w-full px-3.5 py-2 text-left text-xs text-rose-300 hover:bg-rose-500/10"
              >
                {isBlocked ? "Unblock user" : "Block user"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
