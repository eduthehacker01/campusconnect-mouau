-- ============================================================================
-- MOUAU Connect — Migration 059: Liveness Face Verification Frames
-- Stores all 3 liveness poses (nod, open mouth, smile) & metadata in Supabase.
-- ============================================================================

alter table public.verification_requests
  add column if not exists liveness_nod_path text,
  add column if not exists liveness_mouth_path text,
  add column if not exists liveness_smile_path text,
  add column if not exists liveness_checks jsonb not null default '{}'::jsonb;
