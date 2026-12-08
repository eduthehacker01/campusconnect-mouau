-- ============================================================================
-- MOUAU Connect — Migration 021: Allow Video Attachments in Direct Messages
-- Updates direct_messages_attachment_type_check so 'video' is permitted
-- alongside 'image', 'audio', and 'file' (including is_view_once videos).
-- ============================================================================

alter table public.direct_messages
  drop constraint if exists direct_messages_attachment_type_check;

alter table public.direct_messages
  add constraint direct_messages_attachment_type_check
  check (
    attachment_type is null
    or attachment_type in ('image', 'video', 'audio', 'file')
  );
