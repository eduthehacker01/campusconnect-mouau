"use client";

import { useEffect } from "react";
import { extractClipboardImageFile } from "@/lib/utils/clipboardMedia";
import { AlertIcon, CloseIcon } from "@/components/ui/Icons";

export function ChatMessageInput({
  currentConversation,
  sendError,
  pendingPhoto,
  setPendingPhoto,
  handleSendPendingPhoto,
  uploading,
  replyingTo,
  setReplyingTo,
  editingMsg,
  setEditingMsg,
  draft,
  setDraft,
  showEmojis,
  setShowEmojis,
  quickEmojis,
  handleInsertEmoji,
  isCurrentPeerBlocked,
  handleToggleBlockPeer,
  handleSend,
  fileInputRef,
  photoInputRef,
  handlePickedFile,
  recorder,
  inputRef,
  emitTyping,
  syncMobileChatViewport,
  threadListRef,
  handleKeyDown,
  setCameraOpen,
  sending,
  handleMicToggle,
}) {
  useEffect(() => {
    const el = inputRef?.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [draft, inputRef]);

  return (
    <>
      {sendError && (
        <div
          role="alert"
          className="mx-3.5 mb-2 flex items-center gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
        >
          <AlertIcon className="h-3.5 w-3.5 shrink-0" />
          <span>{sendError}</span>
        </div>
      )}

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
                setPendingPhoto((p) => (p ? { ...p, viewOnce: !p.viewOnce } : null))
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

      {(replyingTo || editingMsg) && (
        <div className="flex items-center justify-between gap-2.5 border-t border-white/[0.08] bg-forest-900/95 px-3.5 py-2 text-xs">
          <div className="min-w-0 flex-1 border-l-2 border-brand-400 pl-2.5">
            <p className="text-[11px] font-semibold text-brand-300">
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

      {showEmojis && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-white/[0.08] bg-forest-900/95 px-3 py-2">
          {quickEmojis.map((emoji) => (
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

          <div
            className={`${
              recorder.recording ? "hidden" : "flex"
            } min-w-0 flex-1 items-end rounded-2xl border border-white/[0.1] bg-forest-950 px-3 py-1.5 focus-within:border-brand-500`}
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
              onPaste={(e) => {
                const pastedImg = extractClipboardImageFile(e.clipboardData);
                if (!pastedImg) return;
                e.preventDefault();
                handlePickedFile?.({ target: { files: [pastedImg], value: "" } });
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
              className="max-h-[168px] min-h-[28px] flex-1 resize-none overflow-y-auto bg-transparent py-1 text-xs leading-5 text-white placeholder-slate-400 focus:outline-none sm:text-sm sm:leading-5"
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
              aria-label={
                recorder.recording
                  ? "Stop and send voice note"
                  : "Record voice note"
              }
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
  );
}
