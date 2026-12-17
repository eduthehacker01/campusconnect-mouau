-- ============================================================================
-- MOUAU Connect — WhatsApp-style Message Emoji Reactions
-- Safe, idempotent, additive migration for direct_messages & dating_messages.
-- ============================================================================

alter table public.direct_messages
  add column if not exists reactions jsonb not null default '{}'::jsonb;

alter table public.dating_messages
  add column if not exists reactions jsonb not null default '{}'::jsonb;
