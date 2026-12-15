-- ============================================================================
-- MOUAU Connect — Lost & Found Photo Support
-- Safe, idempotent, non-destructive forward migration.
-- ============================================================================

alter table public.lost_and_found_items
  add column if not exists image_url text;

insert into storage.buckets (id, name, public)
values ('lost-found-images', 'lost-found-images', true)
on conflict (id) do update set public = true;

drop policy if exists "Public read lost found images" on storage.objects;
create policy "Public read lost found images"
  on storage.objects for select
  using (bucket_id = 'lost-found-images');

drop policy if exists "Reporters upload own lost found images" on storage.objects;
create policy "Reporters upload own lost found images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'lost-found-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Reporters delete own lost found images" on storage.objects;
create policy "Reporters delete own lost found images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'lost-found-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
