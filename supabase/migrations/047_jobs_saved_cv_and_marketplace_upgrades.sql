-- ============================================================================
-- MOUAU Connect — Migration 045: Jobs Saved CV + Marketplace Condition/Pickup
-- Safe, idempotent, additive migration. No existing records are deleted.
-- ============================================================================

-- 1. Saved default CV on profiles for 1-click job applications
alter table public.profiles
  add column if not exists default_cv_path text,
  add column if not exists default_cv_name text;

-- 2. Marketplace negotiable toggle & campus pickup spot
alter table public.marketplace_listings
  add column if not exists is_negotiable boolean not null default false,
  add column if not exists pickup_spot text;

create index if not exists marketplace_listings_pickup_spot_idx
  on public.marketplace_listings (pickup_spot)
  where pickup_spot is not null;
