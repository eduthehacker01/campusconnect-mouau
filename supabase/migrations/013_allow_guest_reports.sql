-- ============================================================================
-- MOUAU Connect — Forward Migration: Support Lightweight Guest Safety Reports
-- Allows spam-protected guest submissions to `public.reports` while keeping
-- all submitted reports strictly private (no anon SELECT).
-- ============================================================================

alter table if exists public.reports
  add column if not exists target_title text,
  add column if not exists is_guest_report boolean not null default false;

-- Allow anon INSERT only for guest safety reports with no spoofed reporter_id
drop policy if exists "Guests can submit safety reports" on public.reports;
create policy "Guests can submit safety reports" on public.reports
  for insert to anon
  with check (
    reporter_id is null
    and is_guest_report = true
    and status = 'open'
    and char_length(reason) between 3 and 120
    and (details is null or char_length(details) <= 500)
  );
