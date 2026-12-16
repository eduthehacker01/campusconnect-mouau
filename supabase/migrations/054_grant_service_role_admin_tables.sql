-- ============================================================================
-- MOUAU Connect — Migration 054: Ensure service_role Grants for Admin Portal
-- Safe, additive, idempotent. Fixes "permission denied for table
-- verification_requests" and ensures server-side Admin Portal routes can read/
-- manage all moderated tables via service_role.
-- ============================================================================

grant all on table public.verification_requests to service_role;
grant all on table public.reports to service_role;
grant all on table public.dating_reports to service_role;
grant all on table public.events to service_role;
grant all on table public.jobs to service_role;
grant all on table public.marketplace_listings to service_role;
grant all on table public.services to service_role;
grant all on table public.accommodations to service_role;
grant all on table public.opportunities to service_role;
grant all on table public.blog_articles to service_role;
grant all on table public.lost_and_found_items to service_role;
grant all on table public.businesses to service_role;
grant all on table public.communities to service_role;
grant all on table public.community_posts to service_role;
grant all on table public.community_post_comments to service_role;
grant all on table public.dating_profiles to service_role;
grant all on table public.notifications to service_role;
