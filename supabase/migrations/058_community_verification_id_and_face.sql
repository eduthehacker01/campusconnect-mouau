-- ============================================================================
-- MOUAU Connect — Migration 058: Community Verification (ID Card + Live Face)
-- Adds student/non-student ID & face verification columns + private storage bucket.
-- ============================================================================

-- 1. Extend verification_requests with structured ID & face verification metadata
alter table public.verification_requests
  add column if not exists applicant_type text check (applicant_type in ('student', 'non_student')),
  add column if not exists id_document_type text,
  add column if not exists id_document_path text,
  add column if not exists face_photo_path text;

-- Ensure Marketplace Seller & Blogger are allowed categories
alter table public.verification_requests
  drop constraint if exists verification_requests_category_check;

alter table public.verification_requests
  add constraint verification_requests_category_check check (
    category in (
      'Marketplace Seller',
      'MOUAU Student',
      'MOUAU Graduate/Alumni',
      'Business Owner',
      'Service Provider',
      'Blogger',
      'General Community Member'
    )
  );

-- 2. Create PRIVATE storage bucket for sensitive ID & face verification images
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'verification-docs',
  'verification-docs',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

-- Strict storage RLS: users may only upload/read/delete inside their own folder (<user_id>/...)
drop policy if exists "Users upload own verification docs" on storage.objects;
create policy "Users upload own verification docs"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'verification-docs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users view own verification docs" on storage.objects;
create policy "Users view own verification docs"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'verification-docs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users delete own verification docs" on storage.objects;
create policy "Users delete own verification docs"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'verification-docs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
