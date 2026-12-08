-- ============================================================================
-- MOUAU Connect — Remove All Temporary Demo / Bot Dating Accounts
-- Run this in Supabase SQL Editor whenever you are ready to remove demo bots!
-- Cascades automatically to profiles, dating_profiles, dating_likes, etc.
-- ============================================================================

delete from auth.users
where email like '%@demo.mouauconnect.test';
