-- ============================================================================
-- MOUAU Connect — Migration 071: Preserve Followers on Username Change
-- Automatically migrates `user_follows.target_username` (and authored/seller
-- username snapshots) whenever a member updates their `profiles.username`,
-- safely handling any duplicate `(follower_id, lower(target_username))` pairs.
-- ============================================================================

create or replace function public.sync_username_references_on_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_old text;
  v_new text;
begin
  v_old := lower(trim(coalesce(old.username, '')));
  v_new := lower(trim(coalesce(new.username, '')));

  if v_old = '' or v_new = '' or v_old = v_new then
    return new;
  end if;

  -- Remove duplicate old rows where the follower already follows the new username
  delete from public.user_follows uf_old
  where lower(uf_old.target_username) = v_old
    and exists (
      select 1
      from public.user_follows uf_new
      where uf_new.follower_id = uf_old.follower_id
        and lower(uf_new.target_username) = v_new
    );

  -- Migrate remaining followers to the new username
  update public.user_follows
  set
    target_username = v_new,
    target_name = coalesce(nullif(trim(new.full_name), ''), target_name)
  where lower(target_username) = v_old;

  -- Keep authored articles and marketplace seller links in sync
  update public.blog_articles
  set author_username = v_new
  where author_id = new.id
    and lower(coalesce(author_username, '')) <> v_new;

  update public.marketplace_listings
  set seller_username = v_new
  where seller_id = new.id
    and lower(coalesce(seller_username, '')) <> v_new;

  return new;
end;
$fn$;

drop trigger if exists trg_profiles_sync_username on public.profiles;
create trigger trg_profiles_sync_username
  after update of username on public.profiles
  for each row
  execute function public.sync_username_references_on_profile_update();
