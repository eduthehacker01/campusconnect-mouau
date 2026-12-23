-- ============================================================================
-- MOUAU Connect — Migration 066: Persistent Dating Passes (Swipe Left)
-- Ensures rejected/passed profiles remain hidden from Discover across reloads.
-- Safe, additive, idempotent migration.
-- ============================================================================

create table if not exists public.dating_passes (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references auth.users(id) on delete cascade,
  to_user uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint dating_passes_no_self check (from_user <> to_user),
  constraint dating_passes_unique unique (from_user, to_user)
);

create index if not exists dating_passes_from_user_idx
  on public.dating_passes (from_user, created_at desc);

alter table public.dating_passes enable row level security;

drop policy if exists "Users read own dating passes" on public.dating_passes;
create policy "Users read own dating passes"
  on public.dating_passes for select to authenticated
  using (auth.uid() = from_user);

drop policy if exists "Users create own dating passes" on public.dating_passes;
create policy "Users create own dating passes"
  on public.dating_passes for insert to authenticated
  with check (auth.uid() = from_user and from_user <> to_user);

drop policy if exists "Users delete own dating passes" on public.dating_passes;
create policy "Users delete own dating passes"
  on public.dating_passes for delete to authenticated
  using (auth.uid() = from_user);
