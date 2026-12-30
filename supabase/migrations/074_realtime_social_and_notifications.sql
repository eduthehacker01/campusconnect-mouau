-- ============================================================================
-- MOUAU Connect — Migration 074: Enable Realtime for Notifications & Feeds
-- Adds social tables to `supabase_realtime` publication and grants `service_role`
-- select access on `public.user_follows` so follower post notifications run cleanly.
-- ============================================================================

grant select on table public.user_follows to service_role;

do $pub$
declare
  v_table text;
  v_tables text[] := array[
    'notifications',
    'direct_messages',
    'community_posts',
    'community_post_likes',
    'community_post_comments',
    'community_comment_likes',
    'blog_articles',
    'blog_article_likes',
    'blog_article_comments'
  ];
begin
  foreach v_table in array v_tables loop
    begin
      if to_regclass('public.' || v_table) is not null then
        execute format('alter publication supabase_realtime add table public.%I', v_table);
      end if;
    exception
      when duplicate_object then null;
      when undefined_object then null;
    end;
  end loop;
end;
$pub$;
