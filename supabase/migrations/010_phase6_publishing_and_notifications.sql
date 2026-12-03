-- ============================================================================
-- MOUAU Connect — Migration 010: Live Publishing (Events, Services,
-- Accommodation, Lost & Found) + Notifications & Unread Triggers
-- Self-contained, idempotent, explicit role grants, $fn$ dollar-quoting.
-- ============================================================================

-- 1. Events
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  organiser_id uuid references auth.users(id) on delete set null,
  organiser_name text not null,
  title text not null,
  category text not null,
  starts_at timestamptz not null default now(),
  date_label text,
  venue text not null,
  campus_location text not null default 'MOUAU, Umudike',
  entry_fee text not null default 'Free',
  flyer_url text,
  description text not null,
  interested_count integer not null default 0,
  going_count integer not null default 0,
  status text not null default 'published' check (status in ('draft', 'published', 'cancelled', 'past')),
  created_at timestamptz default now()
);

alter table public.events enable row level security;

drop policy if exists "Public read published events" on public.events;
create policy "Public read published events"
  on public.events for select using (status = 'published');

drop policy if exists "Organisers manage own events" on public.events;
create policy "Organisers manage own events"
  on public.events for insert to authenticated
  with check (auth.uid() = organiser_id);

drop policy if exists "Organisers delete own events" on public.events;
create policy "Organisers delete own events"
  on public.events for delete to authenticated
  using (auth.uid() = organiser_id);

-- 2. Services
create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  provider_id uuid references auth.users(id) on delete set null,
  provider_name text not null,
  provider_verified boolean default false,
  title text not null,
  category text not null,
  campus_location text not null default 'MOUAU, Umudike',
  price_text text not null,
  rating_avg numeric(2,1) default 4.8,
  review_count integer default 0,
  description text not null,
  status text not null default 'published' check (status in ('draft', 'published', 'paused')),
  created_at timestamptz default now()
);

alter table public.services enable row level security;

drop policy if exists "Public read published services" on public.services;
create policy "Public read published services"
  on public.services for select using (status = 'published');

drop policy if exists "Providers create own services" on public.services;
create policy "Providers create own services"
  on public.services for insert to authenticated
  with check (auth.uid() = provider_id);

drop policy if exists "Providers delete own services" on public.services;
create policy "Providers delete own services"
  on public.services for delete to authenticated
  using (auth.uid() = provider_id);

-- 3. Accommodations & Roommates
create table if not exists public.accommodations (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  lister_id uuid references auth.users(id) on delete set null,
  lister_name text not null,
  lister_verified boolean default false,
  title text not null,
  listing_type text not null check (listing_type in ('Room', 'Hostel', 'Self-Contained', 'Shared Apartment', 'Roommate Needed')),
  price_ngn numeric not null default 0,
  price_period text not null default 'per year',
  campus_location text not null default 'MOUAU, Umudike',
  area text not null,
  amenities text[] default '{}',
  description text not null,
  status text not null default 'published' check (status in ('draft', 'published', 'taken')),
  created_at timestamptz default now()
);

alter table public.accommodations enable row level security;

drop policy if exists "Public read published accommodations" on public.accommodations;
create policy "Public read published accommodations"
  on public.accommodations for select using (status = 'published');

drop policy if exists "Listers create own accommodations" on public.accommodations;
create policy "Listers create own accommodations"
  on public.accommodations for insert to authenticated
  with check (auth.uid() = lister_id);

drop policy if exists "Listers delete own accommodations" on public.accommodations;
create policy "Listers delete own accommodations"
  on public.accommodations for delete to authenticated
  using (auth.uid() = lister_id);

-- 4. Lost & Found
create table if not exists public.lost_and_found_items (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  reporter_id uuid references auth.users(id) on delete set null,
  item_status text not null check (item_status in ('LOST', 'FOUND')),
  title text not null,
  campus_location text not null default 'MOUAU, Umudike',
  area_detail text not null,
  reported_label text not null default 'Recently reported',
  description text not null,
  contact_instructions text not null,
  status text not null default 'published' check (status in ('published', 'resolved', 'archived')),
  created_at timestamptz default now()
);

alter table public.lost_and_found_items enable row level security;

drop policy if exists "Public read published lost and found" on public.lost_and_found_items;
create policy "Public read published lost and found"
  on public.lost_and_found_items for select using (status = 'published');

drop policy if exists "Reporters create lost and found" on public.lost_and_found_items;
create policy "Reporters create lost and found"
  on public.lost_and_found_items for insert to authenticated
  with check (auth.uid() = reporter_id);

drop policy if exists "Reporters delete own lost and found" on public.lost_and_found_items;
create policy "Reporters delete own lost and found"
  on public.lost_and_found_items for delete to authenticated
  using (auth.uid() = reporter_id);

-- 5. Notifications Table
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null default 'info',
  title text not null,
  body text,
  href text not null default '/dashboard',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;

drop policy if exists "Users read own notifications" on public.notifications;
create policy "Users read own notifications"
  on public.notifications for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users update own notifications" on public.notifications;
create policy "Users update own notifications"
  on public.notifications for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 6. Automatic Notification Triggers (Direct Messages, Post Comments, Follows)
create or replace function public.notify_on_direct_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if new.recipient_id is not null and new.recipient_id <> new.sender_id then
    insert into public.notifications (user_id, type, title, body, href)
    values (
      new.recipient_id,
      'message',
      'New message from ' || coalesce(new.sender_name, 'a member'),
      left(new.body, 120),
      '/dashboard/messages'
    );
  end if;
  return new;
end;
$fn$;

drop trigger if exists trg_notify_direct_message on public.direct_messages;
create trigger trg_notify_direct_message
  after insert on public.direct_messages
  for each row execute function public.notify_on_direct_message();

create or replace function public.notify_on_post_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_post_author uuid;
  v_comm_slug text;
begin
  select author_id, community_slug into v_post_author, v_comm_slug
  from public.community_posts
  where id = new.post_id;

  if v_post_author is not null and v_post_author <> new.author_id then
    insert into public.notifications (user_id, type, title, body, href)
    values (
      v_post_author,
      'comment',
      coalesce(new.author_name, 'Someone') || ' replied to your post',
      left(new.content, 120),
      '/communities/' || coalesce(v_comm_slug, '')
    );
  end if;
  return new;
end;
$fn$;

drop trigger if exists trg_notify_post_comment on public.community_post_comments;
create trigger trg_notify_post_comment
  after insert on public.community_post_comments
  for each row execute function public.notify_on_post_comment();

create or replace function public.notify_on_user_follow()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_target_id uuid;
  v_follower_name text;
  v_follower_username text;
begin
  select id into v_target_id
  from public.profiles
  where lower(username) = lower(new.target_username)
  limit 1;

  select full_name, username into v_follower_name, v_follower_username
  from public.profiles
  where id = new.follower_id
  limit 1;

  if v_target_id is not null and v_target_id <> new.follower_id then
    insert into public.notifications (user_id, type, title, body, href)
    values (
      v_target_id,
      'follow',
      coalesce(v_follower_name, 'Someone') || ' started following you',
      case when v_follower_username is not null then '@' || v_follower_username else null end,
      case when v_follower_username is not null then '/people/' || v_follower_username else '/dashboard/communities' end
    );
  end if;
  return new;
end;
$fn$;

drop trigger if exists trg_notify_user_follow on public.user_follows;
create trigger trg_notify_user_follow
  after insert on public.user_follows
  for each row execute function public.notify_on_user_follow();

-- 7. Explicit Role Grants
grant usage on schema public to anon, authenticated;
grant select on public.events, public.services, public.accommodations, public.lost_and_found_items to anon, authenticated;
grant insert, delete on public.events, public.services, public.accommodations, public.lost_and_found_items to authenticated;
grant select, update on public.notifications to authenticated;
