-- ============================================================================
-- MOUAU Connect — Migration 012: Public Content Quality & Moderation Cleanup
-- Archives placeholder/test marketplace listings and clears inappropriate
-- public profile biographies without deleting any user accounts.
-- ============================================================================

-- 1. Archive obvious placeholder/test marketplace listings
update public.marketplace_listings
set status = 'archived'
where status = 'published'
  and (
    lower(trim(title)) in ('huii', 'test', 'asdf', 'qwer')
    or description ~* '^neww{4,}$'
  );

-- 2. Clear inappropriate public profile biographies while keeping accounts intact
update public.profiles
set bio = ''
where bio ~* '\bbundas?\b';

-- 3. Mark obviously past events as 'past' if starts_at is in the past
update public.events
set status = 'past'
where status = 'published'
  and starts_at < now();
