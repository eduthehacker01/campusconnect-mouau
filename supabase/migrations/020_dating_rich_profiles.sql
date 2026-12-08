-- ============================================================================
-- MOUAU Connect — Dating Rich Profiles (Multi-Photo Gallery, Video & Prompts)
-- Forward migration (020). Safe to re-run. Plain single quotes (no dollar-quoting).
-- ============================================================================

alter table public.dating_profiles
  add column if not exists photos text[] not null default '{}',
  add column if not exists video_url text,
  add column if not exists looking_for text,
  add column if not exists what_i_love text,
  add column if not exists love_language text,
  add column if not exists department_or_job text,
  add column if not exists personality_prompt text;

-- Backfill existing single photo_url into photos array if photos is still empty
update public.dating_profiles
set photos = array[photo_url]
where photo_url is not null
  and (photos is null or array_length(photos, 1) is null);

-- Ensure dating-photos bucket allows larger video clips (up to 30MB) & common media types
update storage.buckets
set file_size_limit = 31457280
where id = 'dating-photos';
