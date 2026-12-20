-- ============================================================================
-- MOUAU Connect — Food & Businesses Contact Phone & Email Fields
-- Self-contained, safe, idempotent, non-destructive forward migration.
-- ============================================================================

alter table if exists public.businesses
  add column if not exists contact_phone text,
  add column if not exists contact_email text;
