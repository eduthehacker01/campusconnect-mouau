-- ============================================================================
-- MOUAU Connect — Migration 068: Community Editing & Owner-Authorised Admin RBAC
-- Safe, additive, idempotent migration. Does NOT delete or recreate communities,
-- slugs, IDs, memberships, posts, or comments.
-- ============================================================================

-- 1. Add separate Community Profile Picture (avatar_url), optional rules, and Owner-Authorised Admins list
alter table public.communities
  add column if not exists avatar_url text;

alter table public.communities
  add column if not exists rules text;

alter table public.communities
  add column if not exists authorized_admin_ids uuid[] not null default '{}'::uuid[];

create index if not exists communities_authorized_admins_gin_idx
  on public.communities using gin (authorized_admin_ids);

-- 2. Update column-level privileges so authenticated users may update community
-- identity columns (actual authorization is enforced by RLS + trigger below).
revoke insert, update on public.communities from authenticated;

grant insert (
  slug,
  admin_id,
  admin_name,
  name,
  category,
  campus_location,
  description,
  is_public,
  image_url,
  avatar_url
) on public.communities to authenticated;

grant update (
  name,
  category,
  campus_location,
  description,
  rules,
  is_public,
  image_url,
  avatar_url,
  authorized_admin_ids
) on public.communities to authenticated;

-- 3. Protect immutable identity/counter columns and restrict owner-only fields
create or replace function public.enforce_community_update_permissions()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_uid uuid := auth.uid();
  v_role text := coalesce(auth.role(), '');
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

drop trigger if exists trg_enforce_community_update_permissions on public.communities;
create trigger trg_enforce_community_update_permissions
  before update on public.communities
  for each row execute function public.enforce_community_update_permissions();

-- 4. Update Row Level Security UPDATE policy for Owner + Owner-Authorised Admins
drop policy if exists "Admins update own communities" on public.communities;
drop policy if exists "Owners and authorized admins update communities" on public.communities;
create policy "Owners and authorized admins update communities"
  on public.communities for update to authenticated
  using (
    auth.uid() = admin_id
    or auth.uid() = any(coalesce(authorized_admin_ids, '{}'::uuid[]))
  )
  with check (
    auth.uid() = admin_id
    or auth.uid() = any(coalesce(authorized_admin_ids, '{}'::uuid[]))
  );
