-- ============================================================================
-- MOUAU Connect — Unify Advertising Plans to Single ₦1,000 / 24h Package
-- Safe, idempotent, non-destructive forward migration.
-- ============================================================================

update public.ad_settings
set fullscreen_daily_price_ngn = standard_daily_price_ngn,
    updated_at = now()
where id = 1;
