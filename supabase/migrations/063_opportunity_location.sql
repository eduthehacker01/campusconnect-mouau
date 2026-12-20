-- ============================================================================
-- MOUAU Connect — Opportunity Location & Category Constraint Hardening
-- Adds campus_location to public.opportunities and ensures custom/all
-- opportunity and business categories are accepted without check failures.
-- Self-contained, safe, idempotent, non-destructive forward migration.
-- ============================================================================

alter table if exists public.opportunities
  add column if not exists campus_location text default 'MOUAU, Umudike';

alter table if exists public.opportunities
  drop constraint if exists opportunities_opportunity_type_check;

alter table if exists public.businesses
  drop constraint if exists businesses_business_type_check;
