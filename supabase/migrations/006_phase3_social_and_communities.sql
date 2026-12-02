-- ============================================================================
-- MOUAU Connect — Phase 3: Social Networking & Communities Forward Migration
-- Adds follows, community memberships, community posts, likes, comments,
-- and private direct messages with strict Row Level Security.
-- Safe, idempotent, non-destructive. Uses $fn$ dollar-quoting.
-- ============================================================================

-- 1. User Follows
create table if not exists public.user_follows (
  id uuid primary key default gen_random_uuid(),
  follower_id uuid not null references auth.users(id) on delete cascade,
  target_username text not null,
  target_name text not null default '',
  created_at timestamptz not null default now()
);

create unique index if not exists user_follows_unique_idx
  on public.user_follows (follower_id, lower(target_username));

create index if not exists user_follows_target_idx
  on public.user_follows (lower(target_username));

-- 2. Community Memberships
create table if not exists public.community_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  community_slug text not null,
  community_name text not null default '',
  role text not null default 'member',
  created_at timestamptz not null default now()
);

create unique index if not exists community_memberships_unique_idx
  on public.community_memberships (user_id, community_slug);

create index if not exists community_memberships_slug_idx
  on public.community_memberships (community_slug);

-- 3. Community Posts
create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  community_slug text not null,
  community_name text not null default '',
  author_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null,
  author_username text,
  author_avatar_url text,
  title text,
  content text not null,
  likes_count integer not null default 0,
  comments_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists community_posts_slug_created_idx
  on public.community_posts (community_slug, created_at desc);

create index if not exists community_posts_author_created_idx
  on public.community_posts (author_id, created_at desc);

-- 4. Community Post Likes
create table if not exists public.community_post_likes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create unique index if not exists community_post_likes_unique_idx
  on public.community_post_likes (post_id, user_id);

-- 5. Community Post Comments
create table if not exists public.community_post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null,
  author_username text,
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists community_post_comments_post_created_idx
  on public.community_post_comments (post_id, created_at asc);

-- 6. Private Direct Messages
create table if not exists public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  sender_name text not null,
  sender_username text,
  recipient_id uuid references auth.users(id) on delete cascade,
  recipient_username text not null,
  recipient_name text not null default '',
  body text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists direct_messages_sender_idx
  on public.direct_messages (sender_id, created_at desc);

create index if not exists direct_messages_recipient_idx
  on public.direct_messages (recipient_id, created_at desc);

-- 7. Triggers to maintain likes_count and comments_count accurately
create or replace function public.sync_post_likes_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if tg_op = 'INSERT' then
    update public.community_posts
    set likes_count = likes_count + 1
    where id = new.post_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.community_posts
    set likes_count = greatest(0, likes_count - 1)
    where id = old.post_id;
    return old;
  end if;
  return null;
end;
$fn$;

drop trigger if exists trg_post_likes_count on public.community_post_likes;
create trigger trg_post_likes_count
  after insert or delete on public.community_post_likes
  for each row execute function public.sync_post_likes_count();

create or replace function public.sync_post_comments_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if tg_op = 'INSERT' then
    update public.community_posts
    set comments_count = comments_count + 1
    where id = new.post_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.community_posts
    set comments_count = greatest(0, comments_count - 1)
    where id = old.post_id;
    return old;
  end if;
  return null;
end;
$fn$;

drop trigger if exists trg_post_comments_count on public.community_post_comments;
create trigger trg_post_comments_count
  after insert or delete on public.community_post_comments
  for each row execute function public.sync_post_comments_count();

-- 8. Row Level Security Policies
alter table public.user_follows enable row level security;
alter table public.community_memberships enable row level security;
alter table public.community_posts enable row level security;
alter table public.community_post_likes enable row level security;
alter table public.community_post_comments enable row level security;
alter table public.direct_messages enable row level security;

-- Follows
drop policy if exists "Public read follows" on public.user_follows;
create policy "Public read follows"
  on public.user_follows for select
  using (true);

drop policy if exists "Users manage own follows" on public.user_follows;
create policy "Users manage own follows"
  on public.user_follows for insert to authenticated
  with check (auth.uid() = follower_id);

drop policy if exists "Users delete own follows" on public.user_follows;
create policy "Users delete own follows"
  on public.user_follows for delete to authenticated
  using (auth.uid() = follower_id);

-- Community Memberships
drop policy if exists "Public read memberships" on public.community_memberships;
create policy "Public read memberships"
  on public.community_memberships for select
  using (true);

drop policy if exists "Users join communities" on public.community_memberships;
create policy "Users join communities"
  on public.community_memberships for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users leave communities" on public.community_memberships;
create policy "Users leave communities"
  on public.community_memberships for delete to authenticated
  using (auth.uid() = user_id);

-- Community Posts (Explore-First public read; owner write/delete)
drop policy if exists "Public read community posts" on public.community_posts;
create policy "Public read community posts"
  on public.community_posts for select
  using (true);

drop policy if exists "Authenticated users create posts" on public.community_posts;
create policy "Authenticated users create posts"
  on public.community_posts for insert to authenticated
  with check (auth.uid() = author_id);

drop policy if exists "Authors update own posts" on public.community_posts;
create policy "Authors update own posts"
  on public.community_posts for update to authenticated
  using (auth.uid() = author_id)
  with check (auth.uid() = author_id);

drop policy if exists "Authors delete own posts" on public.community_posts;
create policy "Authors delete own posts"
  on public.community_posts for delete to authenticated
  using (auth.uid() = author_id);

-- Post Likes
drop policy if exists "Public read post likes" on public.community_post_likes;
create policy "Public read post likes"
  on public.community_post_likes for select
  using (true);

drop policy if exists "Users like posts" on public.community_post_likes;
create policy "Users like posts"
  on public.community_post_likes for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users unlike posts" on public.community_post_likes;
create policy "Users unlike posts"
  on public.community_post_likes for delete to authenticated
  using (auth.uid() = user_id);

-- Post Comments
drop policy if exists "Public read post comments" on public.community_post_comments;
create policy "Public read post comments"
  on public.community_post_comments for select
  using (true);

drop policy if exists "Users create comments" on public.community_post_comments;
create policy "Users create comments"
  on public.community_post_comments for insert to authenticated
  with check (auth.uid() = author_id);

drop policy if exists "Authors delete own comments" on public.community_post_comments;
create policy "Authors delete own comments"
  on public.community_post_comments for delete to authenticated
  using (auth.uid() = author_id);

-- Direct Messages (Strictly private to sender & recipient)
drop policy if exists "Users read own messages" on public.direct_messages;
create policy "Users read own messages"
  on public.direct_messages for select to authenticated
  using (auth.uid() = sender_id or auth.uid() = recipient_id);

drop policy if exists "Users send own messages" on public.direct_messages;
create policy "Users send own messages"
  on public.direct_messages for insert to authenticated
  with check (auth.uid() = sender_id);

drop policy if exists "Recipients mark messages read" on public.direct_messages;
create policy "Recipients mark messages read"
  on public.direct_messages for update to authenticated
  using (auth.uid() = recipient_id)
  with check (auth.uid() = recipient_id);
