-- ============================================================================
-- MOUAU Connect — Remove All 15 Temporary Test Dating Accounts
-- Run this in Supabase SQL Editor whenever you are ready to launch publicly!
-- Cascades automatically to profiles, dating_profiles, dating_likes, etc.
-- ============================================================================

delete from auth.users
where email like '%@demo.mouauconnect.test';
