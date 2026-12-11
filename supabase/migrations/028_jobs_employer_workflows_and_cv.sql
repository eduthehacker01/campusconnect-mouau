-- ============================================================================
-- MOUAU Connect — Migration 028: Jobs & Opportunities Full Workflow Support
-- Enables employers to close/reopen jobs cleanly while keeping direct links
-- readable as closed, adds CV upload & status/feedback columns on
-- job_applications, grants employers RLS access to view/update applicants
-- for their own job posts, and creates the job-resumes storage bucket.
-- Safe, idempotent, and non-destructive.
-- ============================================================================

-- 1. Ensure jobs table supports optional employer_username and closed visibility
alter table public.jobs
  add column if not exists employer_username text;

drop policy if exists "Public read published jobs" on public.jobs;
drop policy if exists "Public read published and closed jobs" on public.jobs;
create policy "Public read published and closed jobs"
  on public.jobs for select
  using (status in ('published', 'closed'));

-- 2. Extend job_applications with CV URL, employer note, updated_at & richer statuses
alter table public.job_applications
  add column if not exists cv_url text,
  add column if not exists employer_note text,
  add column if not exists updated_at timestamptz not null default now();

do $$
declare
  c_name text;
begin
  select con.conname into c_name
  from pg_constraint con
  join pg_class rel on rel.oid = con.conrelid
  join pg_namespace nsp on nsp.oid = rel.relnamespace
  where nsp.nspname = 'public'
    and rel.relname = 'job_applications'
    and con.contype = 'c'
    and pg_get_constraintdef(con.oid) ilike '%status%';

  if c_name is not null then
    execute format('alter table public.job_applications drop constraint %I', c_name);
  end if;
end $$;

alter table public.job_applications
  add constraint job_applications_status_check
  check (status in ('submitted', 'reviewed', 'shortlisted', 'interview', 'hired', 'rejected', 'withdrawn'));

create index if not exists job_applications_job_slug_idx
  on public.job_applications (job_slug, created_at desc);

-- 3. Tighten applicant update policy (prevent self-promoting status) & add employer RLS
drop policy if exists "Users update own job applications" on public.job_applications;
create policy "Users update own job applications"
  on public.job_applications for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and status in ('submitted', 'withdrawn'));

drop policy if exists "Employers view applications for own jobs" on public.job_applications;
create policy "Employers view applications for own jobs"
  on public.job_applications for select to authenticated
  using (
    exists (
      select 1 from public.jobs j
      where j.slug = job_applications.job_slug
        and j.employer_id = auth.uid()
    )
  );

drop policy if exists "Employers update status for own job applications" on public.job_applications;
create policy "Employers update status for own job applications"
  on public.job_applications for update to authenticated
  using (
    exists (
      select 1 from public.jobs j
      where j.slug = job_applications.job_slug
        and j.employer_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.jobs j
      where j.slug = job_applications.job_slug
        and j.employer_id = auth.uid()
    )
  );

-- 4. Storage bucket for applicant CV / resume uploads
insert into storage.buckets (id, name, public)
values ('job-resumes', 'job-resumes', true)
on conflict (id) do nothing;

drop policy if exists "Authenticated read job resumes" on storage.objects;
create policy "Authenticated read job resumes"
  on storage.objects for select to authenticated
  using (bucket_id = 'job-resumes');

drop policy if exists "Public read job resumes" on storage.objects;
create policy "Public read job resumes"
  on storage.objects for select
  using (bucket_id = 'job-resumes');

drop policy if exists "Users upload own job resumes" on storage.objects;
create policy "Users upload own job resumes"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'job-resumes' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users delete own job resumes" on storage.objects;
create policy "Users delete own job resumes"
  on storage.objects for delete to authenticated
  using (bucket_id = 'job-resumes' and (storage.foldername(name))[1] = auth.uid()::text);
