"use client";

import dynamic from "next/dynamic";

const ChatCameraModal = dynamic(
  () => import("@/components/chat/ChatCameraModal").then((m) => m.ChatCameraModal),
  { ssr: false }
);
const DatingProfileModal = dynamic(
  () => import("@/components/dating/DatingProfileModal").then((m) => m.DatingProfileModal),
  { ssr: false }
);
const ReportUserModal = dynamic(
  () => import("@/components/ui/ReportUserModal").then((m) => m.ReportUserModal),
  { ssr: false }
);

export function DatingPendingPhotoTray({
  pendingPhoto,
  uploading,
  onToggleViewOnce,
  onCancel,
  onSend,
}) {
  if (!pendingPhoto) return null;

  return (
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
          onClick={onToggleViewOnce}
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
          onClick={onCancel}
          className="rounded-lg px-2.5 py-1.5 text-xs text-slate-400 hover:bg-white/[0.06] hover:text-white"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onSend}
          disabled={uploading}
          className="btn-love px-3.5 py-1.5 text-xs"
        >
          {uploading ? "Sending…" : "Send"}
        </button>
      </div>
    </div>
  );
}

export function DatingChatMediaModals({
  cameraOpen,
  onCloseCamera,
  onSendCameraItems,
  viewingPeer,
  peer,
  me,
  userId,
  onClosePeer,
  onBlocked,
  showToast,
  canReport = false,
  reportOpen,
  onCloseReport,
  onSubmitReport,
}) {
  return (
    <>
      {cameraOpen && (
        <ChatCameraModal
          onClose={onCloseCamera}
          onSendItems={onSendCameraItems}
        />
      )}

      {viewingPeer && (
        <DatingProfileModal
          person={peer}
          me={me}
          currentUserId={userId}
          isMatched
          allowReport={canReport}
          canLike={false}
          onClose={onClosePeer}
          onBlocked={onBlocked}
          showToast={showToast}
        />
      )}

      {reportOpen && (
        <ReportUserModal
          targetName={peer.display_name}
          onClose={onCloseReport}
          onSubmit={onSubmitReport}
        />
      )}
    </>
  );
}
