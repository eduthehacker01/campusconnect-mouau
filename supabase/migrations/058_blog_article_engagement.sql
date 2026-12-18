-- ============================================================================
-- MOUAU Connect — Blog Article Likes, Comments, Replies & Comment Likes
-- Additive, idempotent migration (safe on re-run).
-- ============================================================================

alter table public.blog_articles
  add column if not exists likes_count integer not null default 0,
  add column if not exists comments_count integer not null default 0;

-- 1. Blog Article Likes
create table if not exists public.blog_article_likes (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.blog_articles(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (article_id, user_id)
);

create index if not exists blog_article_likes_article_idx
  on public.blog_article_likes (article_id);

-- 2. Blog Article Comments & Replies
create table if not exists public.blog_article_comments (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.blog_articles(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null,
  author_username text,
  parent_comment_id uuid references public.blog_article_comments(id) on delete cascade,
  content text not null,
  likes_count integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists blog_article_comments_article_created_idx
  on public.blog_article_comments (article_id, created_at asc);

-- 3. Blog Article Comment Likes
create table if not exists public.blog_article_comment_likes (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid not null references public.blog_article_comments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (comment_id, user_id)
);

create index if not exists blog_article_comment_likes_comment_idx
  on public.blog_article_comment_likes (comment_id);

-- 4. Count Sync Triggers
create or replace function public.sync_blog_article_likes_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (tg_op = 'INSERT') then
    update public.blog_articles
       set likes_count = coalesce(likes_count, 0) + 1
     where id = new.article_id;
    return new;
  elsif (tg_op = 'DELETE') then
    update public.blog_articles
       set likes_count = greatest(0, coalesce(likes_count, 0) - 1)
     where id = old.article_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_blog_article_likes_count on public.blog_article_likes;
create trigger trg_blog_article_likes_count
  after insert or delete on public.blog_article_likes
  for each row execute function public.sync_blog_article_likes_count();

create or replace function public.sync_blog_article_comments_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (tg_op = 'INSERT') then
    update public.blog_articles
       set comments_count = coalesce(comments_count, 0) + 1
     where id = new.article_id;
    return new;
  elsif (tg_op = 'DELETE') then
    update public.blog_articles
       set comments_count = greatest(0, coalesce(comments_count, 0) - 1)
     where id = old.article_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_blog_article_comments_count on public.blog_article_comments;
create trigger trg_blog_article_comments_count
  after insert or delete on public.blog_article_comments
  for each row execute function public.sync_blog_article_comments_count();

create or replace function public.sync_blog_comment_likes_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (tg_op = 'INSERT') then
    update public.blog_article_comments
       set likes_count = coalesce(likes_count, 0) + 1
     where id = new.comment_id;
    return new;
  elsif (tg_op = 'DELETE') then
    update public.blog_article_comments
       set likes_count = greatest(0, coalesce(likes_count, 0) - 1)
     where id = old.comment_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_blog_comment_likes_count on public.blog_article_comment_likes;
create trigger trg_blog_comment_likes_count
  after insert or delete on public.blog_article_comment_likes
  for each row execute function public.sync_blog_comment_likes_count();

-- 5. RLS & Grants
alter table public.blog_article_likes enable row level security;
alter table public.blog_article_comments enable row level security;
alter table public.blog_article_comment_likes enable row level security;

drop policy if exists "Public read blog article likes" on public.blog_article_likes;
create policy "Public read blog article likes"
  on public.blog_article_likes for select
  using (true);

drop policy if exists "Users like blog articles" on public.blog_article_likes;
create policy "Users like blog articles"
  on public.blog_article_likes for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users unlike blog articles" on public.blog_article_likes;
create policy "Users unlike blog articles"
  on public.blog_article_likes for delete to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Public read blog comments" on public.blog_article_comments;
create policy "Public read blog comments"
  on public.blog_article_comments for select
  using (true);

drop policy if exists "Users create blog comments" on public.blog_article_comments;
create policy "Users create blog comments"
  on public.blog_article_comments for insert to authenticated
  with check (auth.uid() = author_id);

drop policy if exists "Authors delete own blog comments" on public.blog_article_comments;
create policy "Authors delete own blog comments"
  on public.blog_article_comments for delete to authenticated
  using (auth.uid() = author_id);

drop policy if exists "Public read blog comment likes" on public.blog_article_comment_likes;
create policy "Public read blog comment likes"
  on public.blog_article_comment_likes for select
  using (true);

drop policy if exists "Users like blog comments" on public.blog_article_comment_likes;
create policy "Users like blog comments"
  on public.blog_article_comment_likes for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users unlike blog comments" on public.blog_article_comment_likes;
create policy "Users unlike blog comments"
  on public.blog_article_comment_likes for delete to authenticated
  using (auth.uid() = user_id);

grant select on public.blog_article_likes to anon, authenticated;
grant insert, delete on public.blog_article_likes to authenticated;
grant all on public.blog_article_likes to service_role;

grant select on public.blog_article_comments to anon, authenticated;
grant insert, delete on public.blog_article_comments to authenticated;
grant all on public.blog_article_comments to service_role;

grant select on public.blog_article_comment_likes to anon, authenticated;
grant insert, delete on public.blog_article_comment_likes to authenticated;
grant all on public.blog_article_comment_likes to service_role;
