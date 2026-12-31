-- ============================================================================
-- MOUAU Connect — Safe Reviewable Cleanup Script for Test & Demo Records
-- ============================================================================
-- IMPORTANT:
--   1. Review the SELECT preview queries in Step 1 BEFORE running any DELETE/UPDATE.
--   2. Run inside a transaction so you can ROLLBACK if anything unexpected matches.
--   3. Do NOT auto-run in migrations.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- STEP 1: PREVIEW MATCHING RECORDS (Read-only)
-- ----------------------------------------------------------------------------

-- 1a. Test jobs ("good", "worker")
SELECT id, title, employer_name, created_at
FROM public.jobs
WHERE lower(trim(title)) IN ('good', 'worker')
   OR employer_name ILIKE '%(Demo Organization)%';

-- 1b. Test communities ("Test", "Test 2")
SELECT id, name, slug, created_at
FROM public.communities
WHERE lower(trim(name)) IN ('test', 'test 2');

-- 1c. Placeholder "MOUAU connect" ad with mailto: CTA
SELECT id, title, destination_url, status, created_at
FROM public.advertisements
WHERE (title ILIKE '%MOUAU connect%' AND destination_url ILIKE 'mailto:%');

-- 1d. Profane / joke dating profiles
SELECT user_id, display_name, bio, is_bot, created_at
FROM public.dating_profiles
WHERE display_name ~* '\m(fuck|fuk|fck|shit|bitch|asshole|bastard|whore|slut|nigger|nigga|faggot|ashawo|olosho)\M'
   OR bio ~* '\m(fuck|fuk|fck|shit|bitch|asshole|bastard|whore|slut|nigger|nigga|faggot|ashawo|olosho)\M';

-- 1e. Profane or obvious duplicate joke public profiles
SELECT id, full_name, username, bio, created_at
FROM public.profiles
WHERE full_name ~* '\m(fuck|fuk|fck|shit|bitch|asshole|bastard|whore|slut|nigger|nigga|faggot|ashawo|olosho)\M'
   OR username ~* '(fuck|fuk|fck|shit|bitch|asshole|bastard|whore|slut|nigger|nigga|faggot|ashawo|olosho)';

-- ----------------------------------------------------------------------------
-- STEP 2: APPLY CLEANUP (Uncomment BEGIN / COMMIT when ready to execute)
-- ----------------------------------------------------------------------------
-- BEGIN;

-- Remove obvious test jobs
DELETE FROM public.jobs
WHERE lower(trim(title)) IN ('good', 'worker');

-- Strip "(Demo Organization)" tag from any remaining job/employer names
UPDATE public.jobs
SET employer_name = trim(regexp_replace(employer_name, '\s*\(Demo Organization\)', '', 'gi'))
WHERE employer_name ILIKE '%(Demo Organization)%';

-- Remove test communities
DELETE FROM public.communities
WHERE lower(trim(name)) IN ('test', 'test 2');

-- Remove placeholder mailto: ad
DELETE FROM public.advertisements
WHERE title ILIKE '%MOUAU connect%'
  AND destination_url ILIKE 'mailto:%';

-- Hide or remove profane dating profiles
DELETE FROM public.dating_profiles
WHERE display_name ~* '\m(fuck|fuk|fck|shit|bitch|asshole|bastard|whore|slut|nigger|nigga|faggot|ashawo|olosho)\M'
   OR bio ~* '\m(fuck|fuk|fck|shit|bitch|asshole|bastard|whore|slut|nigger|nigga|faggot|ashawo|olosho)\M';

-- Neutralize profane public profile names/usernames if tied to auth.users
UPDATE public.profiles
SET full_name = 'MOUAU Member',
    bio = NULL
WHERE full_name ~* '\m(fuck|fuk|fck|shit|bitch|asshole|bastard|whore|slut|nigger|nigga|faggot|ashawo|olosho)\M';

-- COMMIT;
