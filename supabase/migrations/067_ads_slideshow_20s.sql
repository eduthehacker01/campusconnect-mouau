-- ============================================================================
-- MOUAU Connect — Migration 067: 20s Launch Ad Countdown & Video Creatives
-- Updates default Skip Ad countdown to 20s (still editable in Admin Settings)
-- and ensures ad-creatives bucket accepts short ad videos (MP4/WebM/MOV <=10MB).
-- Safe, additive, idempotent migration.
-- ============================================================================

update public.ad_settings
set
  launch_countdown_seconds = 20,
  updated_at = now()
where id = 1
  and coalesce(launch_countdown_seconds, 5) = 5;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ad-creatives',
  'ad-creatives',
  true,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime']
)
on conflict (id) do update
set public = true,
    file_size_limit = 10485760,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime'];
