-- ============================================================================
-- MOUAU Connect — Dating Chat Media (Voice Notes, Photos, Videos, View Once)
-- Forward migration (022). Safe to re-run. Plain single quotes (no dollar-quoting).
-- ============================================================================

alter table public.dating_messages
  add column if not exists attachment_url text,
  add column if not exists attachment_type text,
  add column if not exists attachment_name text,
  add column if not exists attachment_duration integer,
  add column if not exists is_view_once boolean not null default false,
  add column if not exists view_once_opened boolean not null default false;

alter table public.dating_messages
  drop constraint if exists dating_messages_attachment_type_check;

alter table public.dating_messages
  add constraint dating_messages_attachment_type_check
  check (
    attachment_type is null
    or attachment_type in ('image', 'video', 'audio', 'file')
  );

-- Ensure chat-media storage bucket exists for voice notes & shared media
insert into storage.buckets (id, name, public)
values ('chat-media', 'chat-media', true)
on conflict (id) do nothing;

drop policy if exists "Public read chat media" on storage.objects;
create policy "Public read chat media"
  on storage.objects for select
  using (bucket_id = 'chat-media');

drop policy if exists "Upload own chat media" on storage.objects;
create policy "Upload own chat media"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-media' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Delete own chat media" on storage.objects;
create policy "Delete own chat media"
  on storage.objects for delete to authenticated
  using (bucket_id = 'chat-media' and (storage.foldername(name))[1] = auth.uid()::text);
