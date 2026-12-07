-- ============================================================================
-- MOUAU Connect — Chat media: photos, files and voice notes in direct messages
-- Forward migration. Safe to re-run. Text-only chat keeps working without it.
-- ============================================================================

alter table public.direct_messages
  add column if not exists attachment_url text,
  add column if not exists attachment_type text,
  add column if not exists attachment_name text,
  add column if not exists attachment_duration integer;

alter table public.direct_messages
  drop constraint if exists direct_messages_attachment_type_check;
alter table public.direct_messages
  add constraint direct_messages_attachment_type_check
  check (attachment_type is null or attachment_type in ('image', 'audio', 'file'));

-- Storage bucket for chat media (public read via unguessable link,
-- owner-only write inside their own folder)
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

grant usage on schema public to anon, authenticated;
