-- ============================================================================
-- MOUAU Connect — Migration 060: AI Liveness Passed Timestamp
-- Records exact server-validated timestamp when on-device AI liveness passed.
-- ============================================================================

alter table public.verification_requests
  add column if not exists liveness_passed_at timestamptz;
