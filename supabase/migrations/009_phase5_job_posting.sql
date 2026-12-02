-- ============================================================================
-- MOUAU Connect — Phase 5 Addendum: Authenticated Job Posting
-- Self-contained & idempotent: ensures public.jobs exists, adds employer
-- write RLS, and explicit role grants.
-- ============================================================================

create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  employer_id uuid references auth.users(id) on delete set null,
  employer_name text not null,
  employer_verified boolean default false,
  title text not null,
  job_type text not null check (job_type in ('Part-time', 'Full-time', 'Remote', 'Freelance', 'Temporary', 'Internship')),
  campus_location text not null default 'MOUAU, Umudike',
  work_hours text,
  salary_text text,
  deadline text,
  description text not null,
  requirements text[] default '{}',
  application_instructions text,
  status text not null default 'published' check (status in ('draft', 'published', 'closed', 'archived')),
  is_featured boolean default false,
  created_at timestamptz default now()
);

alter table public.jobs enable row level security;

drop policy if exists "Public read published jobs" on public.jobs;
create policy "Public read published jobs"
  on public.jobs for select
  using (status = 'published');

drop policy if exists "Employers view own jobs" on public.jobs;
create policy "Employers view own jobs"
  on public.jobs for select to authenticated
  using (auth.uid() = employer_id);

drop policy if exists "Employers post jobs" on public.jobs;
create policy "Employers post jobs"
  on public.jobs for insert to authenticated
  with check (auth.uid() = employer_id);

drop policy if exists "Employers update own jobs" on public.jobs;
create policy "Employers update own jobs"
  on public.jobs for update to authenticated
  using (auth.uid() = employer_id)
  with check (auth.uid() = employer_id);

drop policy if exists "Employers delete own jobs" on public.jobs;
create policy "Employers delete own jobs"
  on public.jobs for delete to authenticated
  using (auth.uid() = employer_id);

grant usage on schema public to anon, authenticated;
grant select on public.jobs to anon, authenticated;
grant insert, update, delete on public.jobs to authenticated;
