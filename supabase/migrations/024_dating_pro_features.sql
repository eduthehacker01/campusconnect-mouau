-- ============================================================================
-- MOUAU Connect — Professional Dating Features (021)
-- Forward migration. Safe to re-run. Plain single quotes (no dollar-quoting).
-- 1. Widens bio check constraint to 500 chars (matches rich profile form)
-- 2. Adds last_active_at for "Active now / Active today" presence
-- 3. Adds dating_blocks table & block-aware filtering
-- 4. Adds get_verified_dating_user_ids() for trusted KYC checkmarks
-- ============================================================================

-- 1. Widen dating_profiles.bio check constraint safely
alter table public.dating_profiles
  drop constraint if exists dating_profiles_bio_check;

alter table public.dating_profiles
  add constraint dating_profiles_bio_check
  check (bio is null or char_length(bio) <= 500);

-- 2. Activity timestamp for "Active recently / today" indicators
alter table public.dating_profiles
  add column if not exists last_active_at timestamptz not null default now();

-- 3. User blocking & unmatch safety table
create table if not exists public.dating_blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create index if not exists dating_blocks_blocker_idx
  on public.dating_blocks (blocker_id);

create index if not exists dating_blocks_blocked_idx
  on public.dating_blocks (blocked_id);

alter table public.dating_blocks enable row level security;

drop policy if exists "Read own dating blocks" on public.dating_blocks;
create policy "Read own dating blocks"
  on public.dating_blocks for select to authenticated
  using (auth.uid() = blocker_id or auth.uid() = blocked_id);

drop policy if exists "Create own dating block" on public.dating_blocks;
create policy "Create own dating block"
  on public.dating_blocks for insert to authenticated
  with check (auth.uid() = blocker_id);

drop policy if exists "Remove own dating block" on public.dating_blocks;
create policy "Remove own dating block"
  on public.dating_blocks for delete to authenticated
  using (auth.uid() = blocker_id);

grant select, insert, delete on public.dating_blocks to authenticated;
grant all on public.dating_blocks to service_role;

-- 4. Verified MOUAU KYC user IDs helper (keeps profile privacy intact)
create or replace function public.get_verified_dating_user_ids()
returns table (user_id uuid)
language sql
stable
security definer
set search_path = public
as '
  select dp.user_id
  from public.dating_profiles dp
  join public.profiles p on p.id = dp.user_id
  where dp.is_visible = true
    and p.kyc_status = ''approved'';
';

grant execute on function public.get_verified_dating_user_ids() to authenticated;

-- 5. Update RPCs to exclude blocked users cleanly
create or replace function public.get_dating_matches()
returns table (
  user_id uuid,
  display_name text,
  age integer,
  photo_url text,
  username text,
  matched_at timestamptz
)
language sql
stable
security definer
set search_path = public
as '
  select
    p.user_id,
    p.display_name,
    p.age,
    p.photo_url,
    pr.username,
    greatest(l1.created_at, l2.created_at) as matched_at
  from public.dating_likes l1
  join public.dating_likes l2
    on l2.from_user = l1.to_user and l2.to_user = l1.from_user
  join public.dating_profiles p on p.user_id = l1.to_user
  left join public.profiles pr on pr.id = l1.to_user
  where l1.from_user = auth.uid()
    and not exists (
      select 1 from public.dating_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = l1.to_user)
         or (b.blocker_id = l1.to_user and b.blocked_id = auth.uid())
    )
  order by matched_at desc;
';

create or replace function public.get_who_liked_me()
returns table (
  user_id uuid,
  display_name text,
  age integer,
  location text,
  photo_url text,
  liked_at timestamptz,
  is_locked boolean
)
language sql
stable
security definer
set search_path = public
as '
  select
    case when public.has_dating_access(auth.uid()) then p.user_id else null end as user_id,
    case when public.has_dating_access(auth.uid()) then p.display_name else ''Someone nearby'' end as display_name,
    case when public.has_dating_access(auth.uid()) then p.age else null end as age,
    case when public.has_dating_access(auth.uid()) then p.location else ''MOUAU · Umudike'' end as location,
    p.photo_url,
    l.created_at as liked_at,
    (not public.has_dating_access(auth.uid())) as is_locked
  from public.dating_likes l
  join public.dating_profiles p on p.user_id = l.from_user
  where l.to_user = auth.uid()
    and not exists (
      select 1 from public.dating_likes back_like
      where back_like.from_user = auth.uid()
        and back_like.to_user = l.from_user
    )
    and not exists (
      select 1 from public.dating_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = l.from_user)
         or (b.blocker_id = l.from_user and b.blocked_id = auth.uid())
    )
  order by l.created_at desc;
';

create or replace function public.get_who_viewed_me()
returns table (
  user_id uuid,
  display_name text,
  age integer,
  location text,
  photo_url text,
  viewed_at timestamptz,
  is_locked boolean
)
language sql
stable
security definer
set search_path = public
as '
  select
    case when public.has_dating_access(auth.uid()) then p.user_id else null end as user_id,
    case when public.has_dating_access(auth.uid()) then p.display_name else ''Someone nearby'' end as display_name,
    case when public.has_dating_access(auth.uid()) then p.age else null end as age,
    case when public.has_dating_access(auth.uid()) then p.location else ''MOUAU · Umudike'' end as location,
    p.photo_url,
    v.viewed_at,
    (not public.has_dating_access(auth.uid())) as is_locked
  from public.dating_views v
  join public.dating_profiles p on p.user_id = v.viewer_id
  where v.viewed_id = auth.uid()
    and not exists (
      select 1 from public.dating_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = v.viewer_id)
         or (b.blocker_id = v.viewer_id and b.blocked_id = auth.uid())
    )
  order by v.viewed_at desc
  limit 40;
';
