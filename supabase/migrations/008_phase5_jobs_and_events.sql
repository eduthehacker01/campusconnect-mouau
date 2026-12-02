-- ============================================================================
-- MOUAU Connect — Phase 5: Jobs & Events Workflows Forward Migration
-- Adds job_applications and event_rsvps tables with strict RLS and explicit
-- role grants. Safe, self-contained, idempotent.
-- ============================================================================

-- 1. Job Applications
create table if not exists public.job_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_slug text not null,
  job_title text not null,
  employer_name text not null default '',
  campus_location text not null default 'MOUAU, Umudike',
  applicant_name text not null,
  applicant_email text not null,
  applicant_phone text,
  portfolio_url text,
  cover_note text not null,
  status text not null default 'submitted' check (status in ('submitted', 'reviewed', 'shortlisted', 'withdrawn')),
  created_at timestamptz not null default now()
);

create unique index if not exists job_applications_unique_idx
  on public.job_applications (user_id, job_slug);

create index if not exists job_applications_user_created_idx
  on public.job_applications (user_id, created_at desc);

alter table public.job_applications enable row level security;

drop policy if exists "Users view own job applications" on public.job_applications;
create policy "Users view own job applications"
  on public.job_applications for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users submit own job applications" on public.job_applications;
create policy "Users submit own job applications"
  on public.job_applications for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users update own job applications" on public.job_applications;
create policy "Users update own job applications"
  on public.job_applications for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users withdraw own job applications" on public.job_applications;
create policy "Users withdraw own job applications"
  on public.job_applications for delete to authenticated
  using (auth.uid() = user_id);

-- 2. Event RSVPs (Going / Interested)
create table if not exists public.event_rsvps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_slug text not null,
  event_title text not null,
  event_date_label text,
  event_venue text,
  status text not null check (status in ('going', 'interested')),
  created_at timestamptz not null default now()
);

create unique index if not exists event_rsvps_unique_idx
  on public.event_rsvps (user_id, event_slug);

create index if not exists event_rsvps_slug_idx
  on public.event_rsvps (event_slug, status);

alter table public.event_rsvps enable row level security;

drop policy if exists "Public read event rsvp counts" on public.event_rsvps;
create policy "Public read event rsvp counts"
  on public.event_rsvps for select
  using (true);

drop policy if exists "Users create own event rsvps" on public.event_rsvps;
create policy "Users create own event rsvps"
  on public.event_rsvps for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users update own event rsvps" on public.event_rsvps;
create policy "Users update own event rsvps"
  on public.event_rsvps for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users delete own event rsvps" on public.event_rsvps;
create policy "Users delete own event rsvps"
  on public.event_rsvps for delete to authenticated
  using (auth.uid() = user_id);

-- 3. Explicit Grants
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.job_applications to authenticated;
grant select on public.event_rsvps to anon, authenticated;
grant insert, update, delete on public.event_rsvps to authenticated;
