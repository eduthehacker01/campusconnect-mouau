-- Optional columns for external job application links & flyer images
-- (The app also supports a zero-downtime fallback until this migration is applied.)
alter table public.jobs
  add column if not exists external_apply_url text,
  add column if not exists image_url text,
  add column if not exists image_urls jsonb not null default '[]'::jsonb;
