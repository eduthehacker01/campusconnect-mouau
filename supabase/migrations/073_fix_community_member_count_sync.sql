-- ============================================================================
-- MOUAU Connect — Migration 073: Fix Community Member Count & Service Grants
-- 1. Grants `service_role` full access on `community_memberships` and
--    `account_activities` (fixing "permission denied for table community_memberships").
-- 2. Ensures `authenticated` has select/insert/delete on `community_memberships`.
-- 3. Fixes `enforce_community_update_permissions()` (from migration 068) so
--    internal `sync_community_member_count()` trigger updates when ordinary users
--    join or leave a community are permitted instead of raising 42501, and
--    recomputes exact member_count from `public.community_memberships`.
-- ============================================================================

grant all on table public.community_memberships to service_role;
grant select, insert, delete on table public.community_memberships to authenticated;
grant all on table public.account_activities to service_role;

create or replace function public.enforce_community_update_permissions()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_uid uuid := auth.uid();
  v_role text := coalesce(auth.role(), '');
  v_is_internal_sync boolean := (
    coalesce(current_setting('app.syncing_member_count', true), '') = '1'
  );
  v_is_owner boolean := (v_uid is not null and v_uid = old.admin_id);
  v_is_authorized_admin boolean := (
    v_uid is not null
    and old.authorized_admin_ids is not null
    and v_uid = any(old.authorized_admin_ids)
  );
begin
  -- Allow server-side service_role / SQL migrations (after server RBAC checks)
  if v_role = 'service_role' or v_uid is null then
    return new;
  end if;

  -- Allow internal member_count trigger updates when no identity/config fields changed
  if v_is_internal_sync then
    new.id := old.id;
    new.slug := old.slug;
    new.admin_id := old.admin_id;
    new.admin_name := old.admin_name;
    new.name := old.name;
    new.category := old.category;
    new.campus_location := old.campus_location;
    new.description := old.description;
    new.rules := old.rules;
    new.is_public := old.is_public;
    new.image_url := old.image_url;
    new.avatar_url := old.avatar_url;
    new.authorized_admin_ids := old.authorized_admin_ids;
    new.is_sample := old.is_sample;
    new.created_at := old.created_at;
    return new;
  end if;

  if not v_is_owner and not v_is_authorized_admin then
    raise exception 'Only the community owner or an owner-authorised admin can edit this community.'
      using errcode = '42501';
  end if;

  -- Never alter primary identity, link slug, owner, counts, or creation timestamp
  new.id := old.id;
  new.slug := old.slug;
  new.admin_id := old.admin_id;
  new.admin_name := old.admin_name;
  new.is_sample := old.is_sample;
  new.created_at := old.created_at;

  -- Only the Community Owner may alter authorized_admin_ids, campus_location, or is_public
  if not v_is_owner then
    if new.authorized_admin_ids is distinct from old.authorized_admin_ids
       or new.campus_location is distinct from old.campus_location
       or new.is_public is distinct from old.is_public then
      raise exception 'Only the community owner can manage community admin permissions or structural settings.'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$fn$;

create or replace function public.sync_community_member_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_slug text;
  v_count integer;
begin
  v_slug := coalesce(new.community_slug, old.community_slug);
  if v_slug is null or v_slug = '' then
    return coalesce(new, old);
  end if;

  select count(*)::integer
    into v_count
    from (
      select cm.user_id
        from public.community_memberships cm
       where cm.community_slug = v_slug
      union
      select c.admin_id as user_id
        from public.communities c
       where c.slug = v_slug
         and c.admin_id is not null
    ) all_members;

  perform set_config('app.syncing_member_count', '1', true);

  update public.communities
     set member_count = coalesce(v_count, 0)
   where slug = v_slug;

  return coalesce(new, old);
end;
$fn$;

drop trigger if exists trg_sync_community_member_count on public.community_memberships;
create trigger trg_sync_community_member_count
  after insert or delete on public.community_memberships
  for each row execute function public.sync_community_member_count();

-- Backfill accurate member_count across all communities (including community admin/creator)
update public.communities c
   set member_count = (
     select count(*)::integer
       from (
         select cm.user_id
           from public.community_memberships cm
          where cm.community_slug = c.slug
         union
         select c.admin_id as user_id
          where c.admin_id is not null
       ) all_members
   );
