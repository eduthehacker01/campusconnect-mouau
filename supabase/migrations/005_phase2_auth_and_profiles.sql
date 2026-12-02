-- ============================================================================
-- MOUAU Connect — Phase 2: Authentication & User Management Forward Migration
-- Extends existing public.profiles safely without modifying migrations 001-004.
-- Focus: MOUAU, Umudike & surrounding communities.
-- ============================================================================

-- 1. Ensure public.profiles exists (safe no-op if already created in Supabase)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text,
  username text unique,
  role text default 'MOUAU Student',
  account_category text default 'MOUAU Student',
  campus_location text default 'MOUAU, Umudike',
  college text,
  faculty text,
  department text,
  level text,
  matric_number text,
  bio text default '',
  interests text[] default '{}',
  avatar_url text,
  cover_url text,
  kyc_image_url text,
  kyc_status text default 'unverified' check (kyc_status in ('unverified', 'pending', 'approved', 'rejected')),
  is_public boolean not null default true,
  is_verified_blogger boolean not null default false,
  is_popular_blogger boolean not null default false,
  privacy_settings jsonb not null default '{"show_location": true, "show_academic_info": true, "show_interests": true}'::jsonb,
  notification_settings jsonb not null default '{"email_updates": true, "security_alerts": true, "community_digest": true, "opportunity_alerts": true}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Forward-add Phase 2 columns to existing public.profiles
alter table public.profiles
  add column if not exists account_category text default 'MOUAU Student',
  add column if not exists faculty text,
  add column if not exists cover_url text,
  add column if not exists privacy_settings jsonb not null default '{"show_location": true, "show_academic_info": true, "show_interests": true}'::jsonb,
  add column if not exists notification_settings jsonb not null default '{"email_updates": true, "security_alerts": true, "community_digest": true, "opportunity_alerts": true}'::jsonb,
  add column if not exists updated_at timestamptz not null default now();

-- Case-insensitive unique index on username (allows NULL until set)
create unique index if not exists profiles_username_lower_unique_idx
  on public.profiles (lower(username))
  where username is not null;

-- Keep updated_at fresh on every profile update
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 3. Auto-create a profile row when a new auth.users record is created
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full_name text;
  v_username text;
  v_category text;
  v_location text;
begin
  v_full_name := coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email, '@', 1));
  v_username := lower(nullif(trim(new.raw_user_meta_data->>'username'), ''));
  v_category := coalesce(nullif(trim(new.raw_user_meta_data->>'account_category'), ''), nullif(trim(new.raw_user_meta_data->>'role'), ''), 'MOUAU Student');
  v_location := coalesce(nullif(trim(new.raw_user_meta_data->>'campus_location'), ''), 'MOUAU, Umudike');

  insert into public.profiles (
    id,
    full_name,
    email,
    username,
    role,
    account_category,
    campus_location,
    college,
    faculty,
    department,
    level,
    bio,
    is_public
  ) values (
    new.id,
    v_full_name,
    new.email,
    v_username,
    v_category,
    v_category,
    v_location,
    nullif(trim(new.raw_user_meta_data->>'college'), ''),
    nullif(trim(new.raw_user_meta_data->>'faculty'), ''),
    nullif(trim(new.raw_user_meta_data->>'department'), ''),
    nullif(trim(new.raw_user_meta_data->>'level'), ''),
    coalesce(new.raw_user_meta_data->>'bio', ''),
    true
  )
  on conflict (id) do nothing;

  insert into public.account_activities (user_id, event_type, description)
  values (new.id, 'account_created', 'Created MOUAU Connect account');

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4. Account Activities log (private per user, extensible for future phases)
create table if not exists public.account_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null,
  description text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists account_activities_user_created_idx
  on public.account_activities (user_id, created_at desc);

-- 5. Update public-safe profile view (NEVER exposes email, phone, matric_number, kyc_image_url, or notification_settings)
create or replace view public.public_profiles as
select
  id,
  username,
  full_name,
  coalesce(account_category, role, 'MOUAU Student') as account_category,
  coalesce(account_category, role, 'MOUAU Student') as role,
  case
    when coalesce((privacy_settings->>'show_location')::boolean, true) then campus_location
    else null
  end as campus_location,
  case
    when coalesce((privacy_settings->>'show_academic_info')::boolean, true) then college
    else null
  end as college,
  case
    when coalesce((privacy_settings->>'show_academic_info')::boolean, true) then faculty
    else null
  end as faculty,
  case
    when coalesce((privacy_settings->>'show_academic_info')::boolean, true) then department
    else null
  end as department,
  case
    when coalesce((privacy_settings->>'show_academic_info')::boolean, true) then level
    else null
  end as level,
  bio,
  case
    when coalesce((privacy_settings->>'show_interests')::boolean, true) then interests
    else '{}'::text[]
  end as interests,
  avatar_url,
  cover_url,
  (kyc_status = 'approved') as is_verified,
  is_verified_blogger,
  is_popular_blogger,
  created_at
from public.profiles
where is_public = true
  and username is not null;

grant select on public.public_profiles to anon, authenticated;

-- 6. Safe RPC for checking username availability without exposing private profiles table
create or replace function public.is_username_available(candidate text)
returns boolean
language sql
security definer
set search_path = public
as $$
  select not exists (
    select 1
    from public.profiles
    where lower(username) = lower(trim(candidate))
  );
$$;

grant execute on function public.is_username_available(text) to anon, authenticated;

-- 7. Strict Row Level Security on profiles and account_activities
alter table public.profiles enable row level security;
alter table public.account_activities enable row level security;

-- Drop & recreate Phase 2 policies idempotently
drop policy if exists "Users can view own full profile" on public.profiles;
create policy "Users can view own full profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles
  for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Users can view own account activities" on public.account_activities;
create policy "Users can view own account activities"
  on public.account_activities
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own account activities" on public.account_activities;
create policy "Users can insert own account activities"
  on public.account_activities
  for insert
  to authenticated
  with check (auth.uid() = user_id);

-- 8. Storage buckets for profile avatars and cover images (public read, owner-scoped write)
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('covers', 'covers', true)
on conflict (id) do nothing;

drop policy if exists "Public read avatars" on storage.objects;
create policy "Public read avatars"
  on storage.objects for select
  using (bucket_id = 'avatars');

drop policy if exists "Users manage own avatars" on storage.objects;
create policy "Users manage own avatars"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users update own avatars" on storage.objects;
create policy "Users update own avatars"
  on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users delete own avatars" on storage.objects;
create policy "Users delete own avatars"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Public read covers" on storage.objects;
create policy "Public read covers"
  on storage.objects for select
  using (bucket_id = 'covers');

drop policy if exists "Users manage own covers" on storage.objects;
create policy "Users manage own covers"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'covers' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users update own covers" on storage.objects;
create policy "Users update own covers"
  on storage.objects for update to authenticated
  using (bucket_id = 'covers' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users delete own covers" on storage.objects;
create policy "Users delete own covers"
  on storage.objects for delete to authenticated
  using (bucket_id = 'covers' and (storage.foldername(name))[1] = auth.uid()::text);
