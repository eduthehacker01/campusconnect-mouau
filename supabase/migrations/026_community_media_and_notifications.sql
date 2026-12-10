-- 1. Ensure communities table exists and allow creating communities with optional cover image
create table if not exists public.communities (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  admin_id uuid references auth.users(id) on delete set null,
  admin_name text not null,
  name text not null,
  category text not null,
  campus_location text not null default 'MOUAU, Umudike',
  description text not null,
  member_count integer not null default 0,
  latest_post_preview text,
  is_public boolean not null default true,
  is_sample boolean not null default false,
  image_url text,
  created_at timestamptz default now()
);

alter table public.communities
  add column if not exists image_url text;

alter table public.communities
  add column if not exists is_sample boolean not null default false;

alter table public.communities enable row level security;

grant select on public.communities to anon, authenticated;
grant insert, update, delete on public.communities to authenticated;

drop policy if exists "Public read communities" on public.communities;
create policy "Public read communities"
  on public.communities for select using (true);

drop policy if exists "Authenticated users create communities" on public.communities;
create policy "Authenticated users create communities"
  on public.communities for insert to authenticated
  with check (auth.uid() IS NOT NULL);

drop policy if exists "Admins update own communities" on public.communities;
create policy "Admins update own communities"
  on public.communities for update to authenticated
  using (auth.uid() = admin_id)
  with check (auth.uid() = admin_id);

-- 2. Media gallery (photos & videos) on community posts
alter table public.community_posts
  add column if not exists media_urls jsonb not null default '[]'::jsonb;

-- 3. Picture attachment + likes on community comments
alter table public.community_post_comments
  add column if not exists image_url text;

alter table public.community_post_comments
  add column if not exists likes_count integer not null default 0;

create table if not exists public.community_comment_likes (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid not null references public.community_post_comments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (comment_id, user_id)
);

alter table public.community_comment_likes enable row level security;

grant select on public.community_comment_likes to anon, authenticated;
grant insert, delete on public.community_comment_likes to authenticated;

drop policy if exists "Public read comment likes" on public.community_comment_likes;
create policy "Public read comment likes"
  on public.community_comment_likes for select using (true);

drop policy if exists "Users like comments" on public.community_comment_likes;
create policy "Users like comments"
  on public.community_comment_likes for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users unlike comments" on public.community_comment_likes;
create policy "Users unlike comments"
  on public.community_comment_likes for delete to authenticated
  using (auth.uid() = user_id);

-- 4. Notifications when someone likes a post or likes a comment
create or replace function public.notify_on_post_like()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_author_id uuid;
  v_comm_slug text;
  v_actor_name text;
begin
  select author_id, community_slug
    into v_author_id, v_comm_slug
  from public.community_posts
  where id = new.post_id
  limit 1;

  if v_author_id is null or v_author_id = new.user_id then
    return new;
  end if;

  select coalesce(nullif(trim(full_name), ''), '@' || username, 'Someone')
    into v_actor_name
  from public.profiles
  where id = new.user_id
  limit 1;

  insert into public.notifications (user_id, type, title, body, href)
  values (
    v_author_id,
    'post_like',
    coalesce(v_actor_name, 'Someone') || ' liked your community post',
    'Tap to view the discussion.',
    '/communities/' || coalesce(v_comm_slug, '')
  );
  return new;
end;
$fn$;

drop trigger if exists trg_notify_post_like on public.community_post_likes;
create trigger trg_notify_post_like
  after insert on public.community_post_likes
  for each row execute function public.notify_on_post_like();

create or replace function public.notify_on_comment_like()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_author_id uuid;
  v_post_id uuid;
  v_comm_slug text;
  v_actor_name text;
begin
  select author_id, post_id
    into v_author_id, v_post_id
  from public.community_post_comments
  where id = new.comment_id
  limit 1;

  if v_author_id is null or v_author_id = new.user_id then
    return new;
  end if;

  select community_slug into v_comm_slug
  from public.community_posts
  where id = v_post_id
  limit 1;

  select coalesce(nullif(trim(full_name), ''), '@' || username, 'Someone')
    into v_actor_name
  from public.profiles
  where id = new.user_id
  limit 1;

  insert into public.notifications (user_id, type, title, body, href)
  values (
    v_author_id,
    'comment_like',
    coalesce(v_actor_name, 'Someone') || ' liked your comment',
    'Tap to view the reply.',
    '/communities/' || coalesce(v_comm_slug, '')
  );
  return new;
end;
$fn$;

drop trigger if exists trg_notify_comment_like on public.community_comment_likes;
create trigger trg_notify_comment_like
  after insert on public.community_comment_likes
  for each row execute function public.notify_on_comment_like();
