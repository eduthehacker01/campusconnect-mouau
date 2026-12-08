-- ============================================================================
-- MOUAU Connect — Migration 023: Direct Chat User Blocks
-- Allows authenticated users to block/unblock other members in direct chat.
-- ============================================================================

create table if not exists public.user_blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid references auth.users(id) on delete cascade,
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
  using (auth.uid() = blocker_id or auth.uid() = blocked_id);

drop policy if exists "Users create own blocks" on public.user_blocks;
create policy "Users create own blocks"
  on public.user_blocks for insert to authenticated
  with check (auth.uid() = blocker_id);

drop policy if exists "Users delete own blocks" on public.user_blocks;
create policy "Users delete own blocks"
  on public.user_blocks for delete to authenticated
  using (auth.uid() = blocker_id);
