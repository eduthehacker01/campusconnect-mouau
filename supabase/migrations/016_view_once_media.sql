-- ============================================================================
-- MOUAU Connect — View Once photos in direct messages (016)
-- Forward migration. Safe to re-run. No dollar-quoting.
-- ============================================================================

alter table public.direct_messages
  add column if not exists is_view_once boolean not null default false,
  add column if not exists view_once_opened boolean not null default false;
