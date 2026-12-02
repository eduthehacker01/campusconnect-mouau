-- ============================================================================
-- MOUAU Connect — Forward Migration: Focus Exclusively on MOUAU & Umudike
-- Removes ABSU-specific seed records without rewriting prior migration history
-- or touching unrelated user data.
-- ============================================================================

-- 1. Remove ABSU-specific sample job seeded in 003_seed_public_content.sql
delete from public.jobs
where slug = 'weekend-event-usher-absu-uturu';

-- 2. Update remote contract job description to focus on MOUAU & Umudike
update public.jobs
set description = 'Build responsive web dashboards for local SMEs. Ideal for computer science or engineering students and graduates around MOUAU and Umudike.'
where slug = 'frontend-react-tailwind-developer-contract';

-- 3. Update streetwear sample listing from ABSU/Uturu to Umudike/82 Bus Stop
update public.marketplace_listings
set
  slug = 'retro-oversized-streetwear-tees-umudike',
  seller_name = 'DripPlug Umudike',
  campus_location = '82 Bus Stop & Ndoro',
  description = 'Heavyweight cotton tees available in S, M, L, XL. Delivery across MOUAU, 82 Bus Stop, Ndoro & Umudike.'
where slug = 'retro-oversized-streetwear-tees-absu';
