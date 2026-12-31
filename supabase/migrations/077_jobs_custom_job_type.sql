-- Optional migration: allow custom job_type values in public.jobs
-- (App code also includes an automatic fallback before this migration is run.)
alter table public.jobs
  drop constraint if exists jobs_job_type_check;
