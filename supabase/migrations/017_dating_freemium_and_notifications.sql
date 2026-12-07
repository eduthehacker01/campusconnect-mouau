-- ============================================================================
-- MOUAU Connect — Dating Freemium (5 free likes/day), Who Liked You & Push Alerts
-- Forward migration (017). Safe to re-run. Uses single quotes (no dollar-quoting).
-- ============================================================================

-- 1. Helper: how many likes a user has sent in the last 24 hours
create or replace function public.dating_likes_used_24h(uid uuid)
returns integer
language sql
stable
security definer
set search_path = public
as '
  select count(*)::integer
  from public.dating_likes
  where from_user = uid
    and created_at > now() - interval ''24 hours'';
';

grant execute on function public.dating_likes_used_24h(uuid) to authenticated;

-- 2. Helper: can user send another like right now? (Premium = unlimited, Free = 5/day)
create or replace function public.can_send_dating_like(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as '
  select public.has_dating_access(uid)
     or public.dating_likes_used_24h(uid) < 5;
';

grant execute on function public.can_send_dating_like(uuid) to authenticated;

-- 3. Open dating_profiles to all authenticated 18+ users (no paywall at the door)
drop policy if exists "Dating profiles readable" on public.dating_profiles;
create policy "Dating profiles readable"
  on public.dating_profiles for select to authenticated
  using (auth.uid() = user_id or is_visible = true);

drop policy if exists "Create own dating profile when paid" on public.dating_profiles;
drop policy if exists "Create own dating profile" on public.dating_profiles;
create policy "Create own dating profile"
  on public.dating_profiles for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Update own dating profile when paid" on public.dating_profiles;
drop policy if exists "Update own dating profile" on public.dating_profiles;
create policy "Update own dating profile"
  on public.dating_profiles for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 4. Allow free users up to 5 likes/day, Premium users unlimited
drop policy if exists "Send dating like when paid" on public.dating_likes;
drop policy if exists "Send dating like within quota" on public.dating_likes;
create policy "Send dating like within quota"
  on public.dating_likes for insert to authenticated
  with check (
    auth.uid() = from_user
    and public.can_send_dating_like(auth.uid())
  );

-- 5. Update get_dating_matches() so BOTH free and premium users can chat with mutual matches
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
  order by matched_at desc;
';

grant execute on function public.get_dating_matches() to authenticated;

-- 6. New RPC: Who Liked Me (unblurred for Premium, blurred/masked for Free)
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
  order by l.created_at desc;
';

grant execute on function public.get_who_liked_me() to authenticated;

-- 7. Trigger: Notify on every Dating Like & Mutual Match (also triggers Web Push pop-ups!)
create or replace function public.notify_on_dating_like()
returns trigger
language plpgsql
security definer
set search_path = public
as '
declare
  v_is_match boolean;
  v_from_name text;
  v_to_name text;
  v_from_username text;
  v_to_username text;
begin
  select exists (
    select 1 from public.dating_likes
    where from_user = new.to_user
      and to_user = new.from_user
  ) into v_is_match;

  select display_name into v_from_name from public.dating_profiles where user_id = new.from_user;
  select display_name into v_to_name from public.dating_profiles where user_id = new.to_user;
  select username into v_from_username from public.profiles where id = new.from_user;
  select username into v_to_username from public.profiles where id = new.to_user;

  if v_is_match then
    -- Notify the person who was liked back
    insert into public.notifications (user_id, type, title, body, href)
    values (
      new.to_user,
      ''match'',
      ''It''''s a Match! 🎉'',
      coalesce(v_from_name, ''Someone'') || '' liked you back on MOUAU Dating. Tap to chat!'',
      case
        when coalesce(v_from_username, '''') <> '''' then ''/dashboard/messages?to='' || v_from_username
        else ''/dating''
      end
    );

    -- Notify the person who completed the match
    insert into public.notifications (user_id, type, title, body, href)
    values (
      new.from_user,
      ''match'',
      ''It''''s a Match! 🎉'',
      ''You and '' || coalesce(v_to_name, ''someone'') || '' liked each other. Tap to start chatting!'',
      case
        when coalesce(v_to_username, '''') <> '''' then ''/dashboard/messages?to='' || v_to_username
        else ''/dating''
      end
    );
  else
    -- One-way like: notify recipient (Web Push pops up even when closed!)
    insert into public.notifications (user_id, type, title, body, href)
    values (
      new.to_user,
      ''like'',
      ''Someone liked your dating profile ❤️'',
      ''Open MOUAU Dating to see who liked you.'',
      ''/dating''
    );
  end if;

  return new;
exception when others then
  return new;
end;
';

drop trigger if exists trg_notify_dating_like on public.dating_likes;
create trigger trg_notify_dating_like
  after insert on public.dating_likes
  for each row execute function public.notify_on_dating_like();

grant usage on schema public to anon, authenticated, service_role;
grant all on public.dating_access to service_role;
grant all on public.dating_payments to service_role;
grant select, insert, update, delete on public.dating_profiles to authenticated;
grant select, insert, delete on public.dating_likes to authenticated;
