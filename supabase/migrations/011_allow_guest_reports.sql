-- ============================================================================
-- MOUAU Connect — Migration 011: Support Lightweight Guest Safety Reports
-- Brought in from friend's phase-1-guest-finalisation branch (renamed from 005
-- to avoid collision with Phase 2 migration 005).
-- ============================================================================

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users(id) on delete set null,
  target_type text not null,
  target_id text not null,
  target_title text,
  reason text not null,
  details text,
  is_guest_report boolean not null default false,
  status text not null default 'open' check (status in ('open', 'reviewed', 'dismissed')),
  created_at timestamptz default now()
);

alter table public.reports
  add column if not exists target_title text,
  add column if not exists is_guest_report boolean not null default false;

alter table public.reports enable row level security;

drop policy if exists "Guests can submit safety reports" on public.reports;
create policy "Guests can submit safety reports" on public.reports
  for insert to anon
  with check (
    reporter_id is null
    and is_guest_report = true
    and status = 'open'
    and char_length(reason) between 3 and 120
    and (details is null or char_length(details) <= 500)
  );

grant usage on schema public to anon, authenticated;
grant insert on public.reports to anon, authenticated;
