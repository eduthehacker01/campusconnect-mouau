-- ============================================================================
-- MOUAU Connect — Migration 055: Create public.user_blocks table
-- Fixes HTTP 404 (PGRST205) when Messenger queries/manages user_blocks.
-- Safe, additive, idempotent.
-- ============================================================================

create table if not exists public.user_blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid references auth.users(id) on delete set null,
  blocked_username text not null,
  created_at timestamptz not null default now(),
  unique (blocker_id, blocked_username)
);

create index if not exists user_blocks_blocker_idx
  on public.user_blocks (blocker_id, created_at desc);

alter table public.user_blocks enable row level security;

drop policy if exists "Users read own blocks" on public.user_blocks;
create policy "Users read own blocks"
  on public.user_blocks for select to authenticated
  using (auth.uid() = blocker_id);

drop policy if exists "Users insert own blocks" on public.user_blocks;
create policy "Users insert own blocks"
  on public.user_blocks for insert to authenticated
  with check (auth.uid() = blocker_id);

drop policy if exists "Users delete own blocks" on public.user_blocks;
create policy "Users delete own blocks"
  on public.user_blocks for delete to authenticated
  using (auth.uid() = blocker_id);

grant select, insert, delete on public.user_blocks to authenticated;
grant all on public.user_blocks to service_role;
