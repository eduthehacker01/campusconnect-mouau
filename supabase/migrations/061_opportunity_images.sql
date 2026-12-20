-- ============================================================================
-- MOUAU Connect — Opportunity Images (up to 6 images per opportunity)
-- Self-contained, safe, idempotent, non-destructive forward migration.
-- ============================================================================

alter table if exists public.opportunities
  add column if not exists image_urls jsonb default '[]'::jsonb;

insert into storage.buckets (id, name, public)
values ('opportunity-images', 'opportunity-images', true)
on conflict (id) do update set public = true;

drop policy if exists "Public read opportunity images" on storage.objects;
create policy "Public read opportunity images"
  on storage.objects for select
  using (bucket_id = 'opportunity-images');

drop policy if exists "Users upload own opportunity images" on storage.objects;
create policy "Users upload own opportunity images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'opportunity-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users delete own opportunity images" on storage.objects;
create policy "Users delete own opportunity images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'opportunity-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
