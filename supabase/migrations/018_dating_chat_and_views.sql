-- ============================================================================
-- MOUAU Connect — Private Dating Chat, Profile Views & Who You Liked (018)
-- Forward migration. Safe to re-run. Plain single quotes (no dollar-quoting).
-- ============================================================================

-- 1. Helper: are two users mutually matched on Dating?
create or replace function public.are_dating_matched(u1 uuid, u2 uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as '
  select exists (
    select 1 from public.dating_likes where from_user = u1 and to_user = u2
  ) and exists (
    select 1 from public.dating_likes where from_user = u2 and to_user = u1
  );
';

grant execute on function public.are_dating_matched(uuid, uuid) to authenticated;

-- 2. Private Dating Messages (completely separate from /dashboard/messages business chat)
create table if not exists public.dating_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 1500),
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);

create index if not exists dating_messages_pair_idx
  on public.dating_messages (sender_id, recipient_id, created_at desc);

create index if not exists dating_messages_recipient_idx
  on public.dating_messages (recipient_id, created_at desc);

alter table public.dating_messages enable row level security;

drop policy if exists "Read own dating messages" on public.dating_messages;
create policy "Read own dating messages"
  on public.dating_messages for select to authenticated
  using (auth.uid() = sender_id or auth.uid() = recipient_id);

drop policy if exists "Send dating message to match" on public.dating_messages;
create policy "Send dating message to match"
  on public.dating_messages for insert to authenticated
  with check (
    auth.uid() = sender_id
    and public.are_dating_matched(sender_id, recipient_id)
  );

drop policy if exists "Mark received dating messages read" on public.dating_messages;
create policy "Mark received dating messages read"
  on public.dating_messages for update to authenticated
  using (auth.uid() = recipient_id)
  with check (auth.uid() = recipient_id);

-- Push notification trigger for new private dating messages
create or replace function public.notify_on_dating_message()
returns trigger
language plpgsql
security definer
set search_path = public
as '
declare
  v_sender_name text;
begin
  select display_name into v_sender_name
  from public.dating_profiles
  where user_id = new.sender_id;

  insert into public.notifications (user_id, type, title, body, href)
  values (
    new.recipient_id,
    ''dating_message'',
    coalesce(v_sender_name, ''Your match'') || '' sent you a message 💕'',
    left(new.body, 120),
    ''/dating''
  );
  return new;
exception when others then
  return new;
end;
';

drop trigger if exists trg_notify_dating_message on public.dating_messages;
create trigger trg_notify_dating_message
  after insert on public.dating_messages
  for each row execute function public.notify_on_dating_message();

-- 3. Profile Views ("Who Viewed Your Profile")
create table if not exists public.dating_views (
  id uuid primary key default gen_random_uuid(),
  viewer_id uuid not null references auth.users(id) on delete cascade,
  viewed_id uuid not null references auth.users(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  unique (viewer_id, viewed_id),
  check (viewer_id <> viewed_id)
);

create index if not exists dating_views_viewed_idx
  on public.dating_views (viewed_id, viewed_at desc);

alter table public.dating_views enable row level security;

drop policy if exists "Record own dating view" on public.dating_views;
create policy "Record own dating view"
  on public.dating_views for insert to authenticated
  with check (auth.uid() = viewer_id);

drop policy if exists "Update own dating view timestamp" on public.dating_views;
create policy "Update own dating view timestamp"
  on public.dating_views for update to authenticated
  using (auth.uid() = viewer_id)
  with check (auth.uid() = viewer_id);

drop policy if exists "Read own dating views" on public.dating_views;
create policy "Read own dating views"
  on public.dating_views for select to authenticated
  using (auth.uid() = viewer_id or auth.uid() = viewed_id);

-- 4. RPC: Who Viewed Me (blurred for Free, unblurred for Premium ₦500/mo)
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
  order by v.viewed_at desc
  limit 40;
';

grant execute on function public.get_who_viewed_me() to authenticated;

-- 5. RPC: Who You Liked (shows everyone you liked + whether it is already a match)
create or replace function public.get_who_i_liked()
returns table (
  user_id uuid,
  display_name text,
  age integer,
  location text,
  photo_url text,
  liked_at timestamptz,
  is_match boolean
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
    p.location,
    p.photo_url,
    l.created_at as liked_at,
    exists (
      select 1 from public.dating_likes back_like
      where back_like.from_user = l.to_user
        and back_like.to_user = auth.uid()
    ) as is_match
  from public.dating_likes l
  join public.dating_profiles p on p.user_id = l.to_user
  where l.from_user = auth.uid()
  order by l.created_at desc
  limit 60;
';

grant execute on function public.get_who_i_liked() to authenticated;

-- 6. Explicit grants
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update on public.dating_messages to authenticated;
grant select, insert, update on public.dating_views to authenticated;
grant all on public.dating_messages to service_role;
grant all on public.dating_views to service_role;
