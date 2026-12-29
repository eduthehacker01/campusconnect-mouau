-- ============================================================================
-- MOUAU Connect — Migration 070: Private Profile Search & Direct Lookup RPCs
-- Keeps Private (`is_public = false`) profiles excluded from `public_profiles`
-- (and `/people` directory), while letting explicit search by name/@username
-- and direct `/people/[username]` links resolve active non-bot accounts safely.
-- ============================================================================

create or replace function public.get_discoverable_profile_by_username(target_username text)
returns table (
  id uuid,
  username text,
  full_name text,
  role text,
  account_category text,
  account_status text,
  campus_location text,
  college text,
  faculty text,
  department text,
  level text,
  bio text,
  interests text[],
  avatar_url text,
  cover_url text,
  kyc_status text,
  is_verified_blogger boolean,
  is_popular_blogger boolean,
  created_at timestamptz,
  is_public boolean,
  privacy_settings jsonb,
  student_status text,
  professional_role text,
  approved_roles text[]
)
language sql
security definer
set search_path = public
as $fn$
  select
    p.id,
    p.username,
    p.full_name,
    p.role,
    p.account_category,
    p.account_status,
    p.campus_location,
    p.college,
    p.faculty,
    p.department,
    p.level,
    p.bio,
    p.interests,
    p.avatar_url,
    p.cover_url,
    p.kyc_status,
    p.is_verified_blogger,
    p.is_popular_blogger,
    p.created_at,
    p.is_public,
    p.privacy_settings,
    p.student_status,
    p.professional_role,
    p.approved_roles
  from public.profiles p
  where lower(p.username) = lower(trim(coalesce(target_username, '')))
    and p.username is not null
    and coalesce(p.account_status, 'active') = 'active'
    and coalesce(lower(p.email), '') not like '%@demo.mouauconnect.test'
  limit 1;
$fn$;

grant execute on function public.get_discoverable_profile_by_username(text) to anon, authenticated;

create or replace function public.search_discoverable_profiles(
  search_term text,
  result_limit integer default 20
)
returns table (
  id uuid,
  username text,
  full_name text,
  role text,
  account_category text,
  account_status text,
  campus_location text,
  college text,
  faculty text,
  department text,
  level text,
  bio text,
  interests text[],
  avatar_url text,
  cover_url text,
  kyc_status text,
  is_verified_blogger boolean,
  is_popular_blogger boolean,
  created_at timestamptz,
  is_public boolean,
  privacy_settings jsonb,
  student_status text,
  professional_role text,
  approved_roles text[]
)
language sql
security definer
set search_path = public
as $fn$
  with clean as (
    select regexp_replace(trim(coalesce(search_term, '')), '^@+', '') as q
  )
  select
    p.id,
    p.username,
    p.full_name,
    p.role,
    p.account_category,
    p.account_status,
    p.campus_location,
    p.college,
    p.faculty,
    p.department,
    p.level,
    p.bio,
    p.interests,
    p.avatar_url,
    p.cover_url,
    p.kyc_status,
    p.is_verified_blogger,
    p.is_popular_blogger,
    p.created_at,
    p.is_public,
    p.privacy_settings,
    p.student_status,
    p.professional_role,
    p.approved_roles
  from public.profiles p, clean c
  where length(c.q) >= 2
    and p.username is not null
    and coalesce(p.account_status, 'active') = 'active'
    and coalesce(lower(p.email), '') not like '%@demo.mouauconnect.test'
    and (
      p.username ilike '%' || c.q || '%'
      or p.full_name ilike '%' || c.q || '%'
      or (
        p.is_public = true
        and (
          coalesce(p.department, '') ilike '%' || c.q || '%'
          or coalesce(p.college, '') ilike '%' || c.q || '%'
        )
      )
    )
  order by
    p.is_public desc,
    (lower(p.username) = lower(c.q)) desc,
    p.created_at desc
  limit least(greatest(coalesce(result_limit, 20), 1), 30);
$fn$;

grant execute on function public.search_discoverable_profiles(text, integer) to anon, authenticated;
