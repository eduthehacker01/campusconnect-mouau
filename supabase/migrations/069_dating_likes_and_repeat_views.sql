-- ============================================================================
-- MOUAU Connect — Migration 069: Dating Incoming Like Actions, Active Dot & Repeat Views
-- 1. Allows recipients to decline/delete incoming likes on dating_likes.
-- 2. Updates get_who_liked_me() to include last_active_at (green online dot)
--    and exclude profiles the user already passed in dating_passes.
-- 3. Drops single-row uniqueness on dating_views so repeated visits (including
--    by matched users) record separate view entries and appear multiple times.
-- 4. Adds trg_notify_dating_view to notify users whenever their profile is
--    viewed (matched or unmatched, first or repeat view).
-- Safe, additive, idempotent migration.
-- ============================================================================

-- 1. Allow recipients of a like to decline/remove it
drop policy if exists "Decline incoming dating like" on public.dating_likes;
create policy "Decline incoming dating like"
  on public.dating_likes for delete to authenticated
  using (auth.uid() = to_user);

-- 2. Update get_who_liked_me() to expose safe active presence & skip passed users
drop function if exists public.get_who_liked_me();
create or replace function public.get_who_liked_me()
returns table (
  user_id uuid,
  display_name text,
  age integer,
  location text,
  photo_url text,
  liked_at timestamptz,
  last_active_at timestamptz,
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
    case
      when public.has_dating_access(auth.uid()) then p.last_active_at
      when p.last_active_at >= now() - interval ''15 minutes'' then now()
      else null
    end as last_active_at,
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
      select 1 from public.dating_passes dp
      where dp.from_user = auth.uid()
        and dp.to_user = l.from_user
    )
    and not exists (
      select 1 from public.dating_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = l.from_user)
         or (b.blocker_id = l.from_user and b.blocked_id = auth.uid())
    )
  order by l.created_at desc;
';

grant execute on function public.get_who_liked_me() to authenticated;

-- 3. Drop unique (viewer_id, viewed_id) on dating_views so repeated views create separate entries
do $$
declare
  c_name text;
begin
  for c_name in
    select conname
    from pg_constraint
    where conrelid = 'public.dating_views'::regclass
      and contype = 'u'
  loop
    execute format('alter table public.dating_views drop constraint if exists %I', c_name);
  end loop;
end $$;

alter table public.dating_views
  add column if not exists visit_id text;

create unique index if not exists dating_views_visit_id_uidx
  on public.dating_views (visit_id)
  where visit_id is not null;

create index if not exists dating_views_viewer_viewed_idx
  on public.dating_views (viewer_id, viewed_id, viewed_at desc);

-- Ensure get_who_viewed_me returns repeat visits & matched viewer entries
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
  limit 60;
';

grant execute on function public.get_who_viewed_me() to authenticated;

-- 4. Notify user whenever someone views their dating profile (matched or unmatched, first or repeat)
create or replace function public.notify_on_dating_view()
returns trigger
language plpgsql
security definer
set search_path = public
as '
begin
  if new.viewed_id is null or new.viewer_id is null or new.viewed_id = new.viewer_id then
    return new;
  end if;

  insert into public.notifications (user_id, type, title, body, href)
  values (
    new.viewed_id,
    ''view'',
    ''Someone viewed your dating profile 👀'',
    ''Open MOUAU Dating to see who checked out your profile.'',
    ''/dating''
  );

  return new;
exception when others then
  return new;
end;
';

drop trigger if exists trg_notify_dating_view on public.dating_views;
create trigger trg_notify_dating_view
  after insert or update of viewed_at on public.dating_views
  for each row execute function public.notify_on_dating_view();

-- 5. Ensure service_role has grants on account_activities and profiles too
grant all on table public.account_activities to service_role;
grant all on table public.profiles to service_role;
