-- 1. Support threaded comment replies
alter table public.community_post_comments
  add column if not exists parent_comment_id uuid references public.community_post_comments(id) on delete cascade;

-- 2. Keep community_post_comments.likes_count synced on like/unlike + backfill
create or replace function public.sync_comment_likes_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if (tg_op = 'INSERT') then
    update public.community_post_comments
       set likes_count = coalesce(likes_count, 0) + 1
     where id = new.comment_id;
    return new;
  elsif (tg_op = 'DELETE') then
    update public.community_post_comments
       set likes_count = greatest(0, coalesce(likes_count, 0) - 1)
     where id = old.comment_id;
    return old;
  end if;
  return null;
end;
$fn$;

drop trigger if exists trg_sync_comment_likes_count on public.community_comment_likes;
create trigger trg_sync_comment_likes_count
  after insert or delete on public.community_comment_likes
  for each row execute function public.sync_comment_likes_count();

-- Backfill any existing comment like counts
update public.community_post_comments c
   set likes_count = coalesce((
     select count(*)::integer
     from public.community_comment_likes l
     where l.comment_id = c.id
   ), 0);

-- 3. Notify post author (and parent comment author on replies) when someone comments
create or replace function public.notify_on_post_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_post_author_id uuid;
  v_comm_slug text;
  v_parent_author_id uuid;
  v_actor_name text;
begin
  select author_id, community_slug
    into v_post_author_id, v_comm_slug
  from public.community_posts
  where id = new.post_id
  limit 1;

  select coalesce(nullif(trim(full_name), ''), '@' || username, nullif(trim(new.author_name), ''), 'Someone')
    into v_actor_name
  from public.profiles
  where id = new.author_id
  limit 1;

  v_actor_name := coalesce(v_actor_name, nullif(trim(new.author_name), ''), 'Someone');

  if v_post_author_id is not null and v_post_author_id <> new.author_id then
    insert into public.notifications (user_id, type, title, body, href)
    values (
      v_post_author_id,
      'post_comment',
      v_actor_name || ' commented on your post',
      coalesce(nullif(left(trim(new.content), 120), ''), 'Tap to view the comment.'),
      '/communities/' || coalesce(v_comm_slug, '')
    );
  end if;

  if new.parent_comment_id is not null then
    select author_id into v_parent_author_id
    from public.community_post_comments
    where id = new.parent_comment_id
    limit 1;

    if v_parent_author_id is not null
       and v_parent_author_id <> new.author_id
       and v_parent_author_id <> coalesce(v_post_author_id, '00000000-0000-0000-0000-000000000000'::uuid) then
      insert into public.notifications (user_id, type, title, body, href)
      values (
        v_parent_author_id,
        'comment_reply',
        v_actor_name || ' replied to your comment',
        coalesce(nullif(left(trim(new.content), 120), ''), 'Tap to view the reply.'),
        '/communities/' || coalesce(v_comm_slug, '')
      );
    end if;
  end if;

  return new;
end;
$fn$;

drop trigger if exists trg_notify_post_comment on public.community_post_comments;
create trigger trg_notify_post_comment
  after insert on public.community_post_comments
  for each row execute function public.notify_on_post_comment();
