-- ============================================================================
-- MOUAU Connect — Migration 065: Registration Category, Student Status &
-- Role-Based Verification & Publishing Permissions
--
-- Safe, additive, idempotent, non-destructive forward migration.
-- Preserves all existing accounts, profiles, accommodations, verification
-- requests, jobs, services, businesses, and blog articles.
-- ============================================================================

-- 1. Extend public.profiles with separate Student Status, Professional Role,
--    and administrator-controlled Approved Roles & Role Statuses.
alter table public.profiles
  add column if not exists student_status text
    check (student_status in ('MOUAU Student', 'Non-Student')),
  add column if not exists professional_role text default 'General User',
  add column if not exists approved_roles text[] not null default '{}'::text[],
  add column if not exists role_statuses jsonb not null default '{}'::jsonb;

-- Backfill existing profiles safely without overwriting explicit values
update public.profiles
set
  student_status = coalesce(
    student_status,
    case
      when lower(coalesce(account_category, role, '')) like '%student%'
        and lower(coalesce(account_category, role, '')) not like '%non-student%'
        then 'MOUAU Student'
      else 'Non-Student'
    end
  ),
  professional_role = coalesce(
    nullif(trim(professional_role), ''),
    case coalesce(account_category, role, '')
      when 'Business Owner' then 'Business Owner'
      when 'Service Provider' then 'Service Provider'
      when 'Employer' then 'Employer / Recruiter'
      when 'Blogger' then 'Blogger / Content Creator'
      when 'Others' then 'Other'
      when 'Other Community Member' then 'Other'
      else 'General User'
    end
  ),
  approved_roles = case
    when is_verified_blogger = true and not (approved_roles @> array['blogger_creator']::text[])
      then array_append(approved_roles, 'blogger_creator')
    else approved_roles
  end,
  role_statuses = case
    when is_verified_blogger = true and coalesce(role_statuses->>'blogger_creator', '') = ''
      then role_statuses || '{"blogger_creator": "approved"}'::jsonb
    else role_statuses
  end;

create index if not exists profiles_student_status_idx
  on public.profiles (student_status);

create index if not exists profiles_professional_role_idx
  on public.profiles (professional_role);

create index if not exists profiles_approved_roles_gin_idx
  on public.profiles using gin (approved_roles);

-- 2. Prevent ordinary users from modifying approved_roles / role_statuses
--    alongside existing admin_role, enforcement statuses, and KYC flags.
create or replace function public.protect_profile_privileged_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if current_user in ('postgres', 'supabase_admin')
     or coalesce(current_setting('role', true), '') = 'service_role' then
    return new;
  end if;

  if old.is_admin is distinct from new.is_admin
     or old.admin_role is distinct from new.admin_role then
    raise exception 'Only authorized platform provisioning may modify administrator privileges.' using errcode = '42501';
  end if;

  if old.account_status is distinct from new.account_status
     or old.suspended_until is distinct from new.suspended_until
     or old.suspension_reason is distinct from new.suspension_reason
     or old.suspended_by is distinct from new.suspended_by
     or old.banned_at is distinct from new.banned_at
     or old.ban_reason is distinct from new.ban_reason
     or old.banned_by is distinct from new.banned_by
     or old.deleted_at is distinct from new.deleted_at then
    raise exception 'Account enforcement statuses are administrator-managed.' using errcode = '42501';
  end if;

  if old.kyc_status is distinct from new.kyc_status
     or old.is_verified_blogger is distinct from new.is_verified_blogger
     or old.is_popular_blogger is distinct from new.is_popular_blogger
     or old.approved_roles is distinct from new.approved_roles
     or old.role_statuses is distinct from new.role_statuses then
    raise exception 'Verification badges, KYC status, and approved roles are administrator-managed.' using errcode = '42501';
  end if;

  return new;
end;
$fn$;

drop trigger if exists trg_protect_profile_privileged_columns on public.profiles;
create trigger trg_protect_profile_privileged_columns
  before update on public.profiles
  for each row execute function public.protect_profile_privileged_columns();

-- 3. Update new-user auth trigger so student_status and professional_role are
--    recorded from signup metadata while keeping approved_roles strictly empty.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_full_name text;
  v_username text;
  v_student_status text;
  v_prof_role text;
  v_category text;
  v_location text;
begin
  v_full_name := coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email, '@', 1));
  v_username := lower(nullif(trim(new.raw_user_meta_data->>'username'), ''));
  v_student_status := case
    when trim(coalesce(new.raw_user_meta_data->>'student_status', '')) in ('MOUAU Student', 'Non-Student')
      then trim(new.raw_user_meta_data->>'student_status')
    when lower(coalesce(new.raw_user_meta_data->>'account_category', new.raw_user_meta_data->>'role', '')) = 'mouau student'
      then 'MOUAU Student'
    else 'Non-Student'
  end;
  v_prof_role := coalesce(nullif(trim(new.raw_user_meta_data->>'professional_role'), ''), 'General User');
  v_category := coalesce(
    nullif(trim(new.raw_user_meta_data->>'account_category'), ''),
    nullif(trim(new.raw_user_meta_data->>'role'), ''),
    v_student_status
  );
  v_location := coalesce(nullif(trim(new.raw_user_meta_data->>'campus_location'), ''), 'MOUAU, Umudike');

  insert into public.profiles (
    id, full_name, email, username, role, account_category, student_status, professional_role,
    approved_roles, role_statuses, campus_location, college, faculty, department, level, bio, is_public
  ) values (
    new.id, v_full_name, new.email, v_username, v_category, v_category, v_student_status, v_prof_role,
    '{}'::text[], '{}'::jsonb, v_location,
    case when v_student_status = 'MOUAU Student' then nullif(trim(new.raw_user_meta_data->>'college'), '') else null end,
    case when v_student_status = 'MOUAU Student' then nullif(trim(new.raw_user_meta_data->>'faculty'), '') else null end,
    case when v_student_status = 'MOUAU Student' then nullif(trim(new.raw_user_meta_data->>'department'), '') else null end,
    case when v_student_status = 'MOUAU Student' then nullif(trim(new.raw_user_meta_data->>'level'), '') else null end,
    coalesce(new.raw_user_meta_data->>'bio', ''),
    true
  )
  on conflict (id) do nothing;

  insert into public.account_activities (user_id, event_type, description)
  values (new.id, 'account_created', 'Created MOUAU Connect account');

  return new;
end;
$fn$;

-- Update public_profiles view safely (append new columns at the end)
create or replace view public.public_profiles as
select
  id,
  username,
  full_name,
  coalesce(account_category, role, 'MOUAU Student') as account_category,
  coalesce(account_category, role, 'MOUAU Student') as role,
  case when coalesce((privacy_settings->>'show_location')::boolean, true) then campus_location else null end as campus_location,
  case when coalesce((privacy_settings->>'show_academic_info')::boolean, true) then college else null end as college,
  case when coalesce((privacy_settings->>'show_academic_info')::boolean, true) then faculty else null end as faculty,
  case when coalesce((privacy_settings->>'show_academic_info')::boolean, true) then department else null end as department,
  case when coalesce((privacy_settings->>'show_academic_info')::boolean, true) then level else null end as level,
  bio,
  case when coalesce((privacy_settings->>'show_interests')::boolean, true) then interests else '{}'::text[] end as interests,
  avatar_url,
  cover_url,
  (kyc_status = 'approved') as is_verified,
  is_verified_blogger,
  is_popular_blogger,
  created_at,
  student_status,
  professional_role,
  approved_roles
from public.profiles
where is_public = true
  and username is not null;

grant select on public.public_profiles to anon, authenticated;

-- 4. Extend public.verification_requests to unify Identity & Role Applications
--    (Accommodation Agent, Property Owner / Landlord, Business Owner,
--     Service Provider, Employer / Recruiter, Blogger / Content Creator).
alter table public.verification_requests
  add column if not exists request_kind text not null default 'identity'
    check (request_kind in ('identity', 'role_application')),
  add column if not exists target_role text,
  add column if not exists application_data jsonb not null default '{}'::jsonb,
  add column if not exists supporting_doc_paths text[] not null default '{}'::text[],
  add column if not exists suspended_at timestamptz,
  add column if not exists suspended_by uuid references auth.users(id) on delete set null,
  add column if not exists suspension_reason text;

create index if not exists verification_requests_target_role_idx
  on public.verification_requests (target_role, status);

create index if not exists verification_requests_kind_idx
  on public.verification_requests (request_kind, created_at desc);

alter table public.verification_requests
  drop constraint if exists verification_requests_category_check;

alter table public.verification_requests
  add constraint verification_requests_category_check check (
    category in (
      'Marketplace Seller',
      'MOUAU Student',
      'MOUAU Graduate/Alumni',
      'Business Owner',
      'Service Provider',
      'Blogger',
      'Blogger / Content Creator',
      'General Community Member',
      'General User',
      'Accommodation Agent',
      'Property Owner / Landlord',
      'Employer / Recruiter',
      'Other',
      'accommodation_agent',
      'property_owner',
      'business_owner',
      'service_provider',
      'employer_recruiter',
      'blogger_creator'
    )
  );

alter table public.verification_requests
  drop constraint if exists verification_requests_status_check;

alter table public.verification_requests
  add constraint verification_requests_status_check check (
    status in (
      'pending',
      'under_review',
      'info_requested',
      'approved',
      'rejected',
      'suspended',
      'revoked'
    )
  );

-- Allow private verification-docs bucket to store JPG, PNG, WebP, and PDF evidence
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'verification-docs',
  'verification-docs',
  false,
  8388608,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = 8388608,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

-- 5. Server & RLS enforcement: ONLY approved Accommodation Agents or approved
--    Property Owners / Landlords (or authorised platform admins) may create or edit accommodations.
create or replace function public.can_publish_accommodation(p_uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $fn$
  select exists (
    select 1
    from public.profiles p
    where p.id = p_uid
      and coalesce(p.account_status, 'active') = 'active'
      and (
        (
          (p.approved_roles @> array['accommodation_agent']::text[] or coalesce(p.role_statuses->>'accommodation_agent', '') = 'approved')
          and coalesce(p.role_statuses->>'accommodation_agent', '') not in ('suspended', 'rejected')
        )
        or (
          (p.approved_roles @> array['property_owner']::text[] or coalesce(p.role_statuses->>'property_owner', '') = 'approved')
          and coalesce(p.role_statuses->>'property_owner', '') not in ('suspended', 'rejected')
        )
        or p.is_admin = true
        or p.admin_role in ('super_admin', 'moderator', 'support_admin')
      )
  );
$fn$;

grant execute on function public.can_publish_accommodation(uuid) to authenticated;

drop policy if exists "Listers create own accommodations" on public.accommodations;
create policy "Listers create own accommodations"
  on public.accommodations for insert to authenticated
  with check (
    auth.uid() = lister_id
    and public.can_publish_accommodation(auth.uid())
  );

drop policy if exists "Listers update own accommodations" on public.accommodations;
create policy "Listers update own accommodations"
  on public.accommodations for update to authenticated
  using (
    auth.uid() = lister_id
    and public.can_publish_accommodation(auth.uid())
  )
  with check (
    auth.uid() = lister_id
    and public.can_publish_accommodation(auth.uid())
  );
