-- Ensure marketplace & chat-media storage buckets allow up to 30MB videos & product photos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'marketplace',
    'marketplace',
    true,
    31457280,
    array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/avif', 'video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v']
  ),
  (
    'chat-media',
    'chat-media',
    true,
    31457280,
    null
  )
on conflict (id) do update
set public = true,
    file_size_limit = greatest(coalesce(storage.buckets.file_size_limit, 0), 31457280);
