"use client";

import { useEffect, useState } from "react";
import { normalizeUsername } from "@/lib/utils/auth";
import { ExpandableChatText } from "@/components/chat/ExpandableChatText";
import { MessageAttachment } from "@/components/chat/MessageAttachment";
import {
  MessageReactionChips,
  ReactionPickerPill,
  normalizeReactionsMap,
} from "@/components/chat/MessageReactionBar";

export function ChatMessageList({
  currentConversation,
  userId,
  threadListRef,
  threadEndRef,
  showScrollDown,
  setShowScrollDown,
  openMenuId,
  setOpenMenuId,
  openActionsMenu,
  swipeState,
  selectionMode,
  selectedMsgIds,
  toggleSelectMsg,
  highlightedMsgId,
  typingPeers,
  handleBubblePointerDown,
  handleBubblePointerMove,
  handleBubblePointerEnd,
  handleStartReply,
  setForwardItems,
  handleCopyMessage,
  handleStartEdit,
  handleDeleteForEveryone,
  handleDeleteForMe,
  handleToggleReaction,
  jumpToMessage,
  handleViewOnceOpened,
  handleCall,
  isWithinEditWindow,
  isPlaceholderBody,
  formatDayLabel,
  formatBubbleTime,
  SeenEye,
  TypingDots,
}) {
  const [reactPickerMsgId, setReactPickerMsgId] = useState(null);

  useEffect(() => {
    if (!reactPickerMsgId) return;
    const close = () => setReactPickerMsgId(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [reactPickerMsgId]);

  useEffect(() => {
    if (openMenuId) setReactPickerMsgId(null);
  }, [openMenuId]);
  return (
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
              Your chat history with @{currentConversation.username} will appear
              here.
            </p>
          </div>
        ) : (
          currentConversation.messages.map((msg, idx) => {
            const isMe = msg.sender_id === userId;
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
            const reactOpen = reactPickerMsgId === msg.id;
            const reactionsMap = normalizeReactionsMap(msg.reactions);
            const myReaction = userId ? reactionsMap[userId] || "" : "";
            const swipeOffset = swipeState.id === msg.id ? swipeState.offset : 0;
            const menuPosClass = idx < 2 ? "top-8" : "bottom-8";

            const renderMenuItems = (alignClass) => (
              <div
                onClick={(e) => e.stopPropagation()}
                className={`absolute ${menuPosClass} z-30 flex flex-col gap-1.5 ${alignClass} ${
                  isMe ? "items-end" : "items-start"
                }`}
              >
                {!isDeleted && (
                  <ReactionPickerPill
                    currentUserEmoji={myReaction}
                    onSelect={(emoji) => {
                      setOpenMenuId(null);
                      handleToggleReaction?.(msg, emoji);
                    }}
                  />
                )}
                <div className="pop-in w-44 rounded-xl border border-white/[0.14] bg-forest-900 p-1 text-xs shadow-2xl">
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

                  {isMe && !msg._optimistic && (
                    <div className="flex shrink-0 items-center gap-0.5 self-center">
                      {!isDeleted && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuId(null);
                            setReactPickerMsgId((cur) => (cur === msg.id ? null : msg.id));
                          }}
                          aria-label="React to message"
                          title="React"
                          className={`flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-white/[0.08] hover:text-white ${
                            reactOpen
                              ? "bg-white/[0.08] text-white opacity-100"
                              : "opacity-70 sm:opacity-0 sm:group-hover:opacity-100"
                          }`}
                        >
                          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="9" />
                            <path d="M8.5 14.5s1.3 2 3.5 2 3.5-2 3.5-2" />
                            <circle cx="9" cy="10" r="0.8" fill="currentColor" />
                            <circle cx="15" cy="10" r="0.8" fill="currentColor" />
                          </svg>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (menuOpen) setOpenMenuId(null);
                          else openActionsMenu(msg.id);
                        }}
                        aria-label="Message actions"
                        title="Message actions (or hold message)"
                        className={`flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-white/[0.08] hover:text-white ${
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
                    </div>
                  )}

                  <div
                    style={
                      swipeOffset > 0
                        ? { transform: `translateX(${swipeOffset}px)` }
                        : undefined
                    }
                    className={`flex max-w-[82%] flex-col sm:max-w-[72%] ${
                      swipeOffset > 0 ? "transition-none" : "transition"
                    }`}
                  >
                    <div
                      className={`w-full rounded-2xl px-3.5 py-2 shadow-sm transition ${
                        highlightedMsgId === msg.id ? "ring-2 ring-brand-400" : ""
                      } ${
                        isDeleted
                          ? "border border-white/[0.08] bg-forest-900/70 text-slate-400"
                          : isMe
                          ? "rounded-br-sm bg-brand-600 text-white"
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
                              msg.body.match(/^📞\s*Missed\s+(voice|video)\s+call/i);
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
                                      Missed {isMissedVideo ? "video" : "voice"} call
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
                              <ExpandableChatText
                                text={msg.body}
                                isMe={isMe}
                                accent="brand"
                              />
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

                    {!isDeleted && !msg._optimistic && (
                      <MessageReactionChips
                        reactions={reactionsMap}
                        userId={userId}
                        isMe={isMe}
                        onToggle={(emoji) => handleToggleReaction?.(msg, emoji)}
                      />
                    )}
                  </div>

                  {!isMe && !msg._optimistic && (
                    <div className="flex shrink-0 items-center gap-0.5 self-center">
                      {!isDeleted && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuId(null);
                            setReactPickerMsgId((cur) => (cur === msg.id ? null : msg.id));
                          }}
                          aria-label="React to message"
                          title="React"
                          className={`flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-white/[0.08] hover:text-white ${
                            reactOpen
                              ? "bg-white/[0.08] text-white opacity-100"
                              : "opacity-70 sm:opacity-0 sm:group-hover:opacity-100"
                          }`}
                        >
                          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="9" />
                            <path d="M8.5 14.5s1.3 2 3.5 2 3.5-2 3.5-2" />
                            <circle cx="9" cy="10" r="0.8" fill="currentColor" />
                            <circle cx="15" cy="10" r="0.8" fill="currentColor" />
                          </svg>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (menuOpen) setOpenMenuId(null);
                          else openActionsMenu(msg.id);
                        }}
                        aria-label="Message actions"
                        title="Message actions (or hold message)"
                        className={`flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-white/[0.08] hover:text-white ${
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
                    </div>
                  )}

                  {reactOpen && !isDeleted && (
                    <div
                      className={`absolute ${menuPosClass} z-30 ${
                        isMe ? "right-2" : "left-2"
                      }`}
                    >
                      <ReactionPickerPill
                        currentUserEmoji={myReaction}
                        onSelect={(emoji) => {
                          setReactPickerMsgId(null);
                          handleToggleReaction?.(msg, emoji);
                        }}
                      />
                    </div>
                  )}

                  {menuOpen && renderMenuItems(isMe ? "right-2" : "left-2")}
                </div>
              </div>
            );
          })
        )}

        {!currentConversation.isSelf &&
          typingPeers.has(normalizeUsername(currentConversation.username)) && (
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
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
      )}
    </div>
  );
}
