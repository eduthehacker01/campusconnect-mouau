-- ============================================================================
-- MOUAU Connect — Admin Portal Phase 2: Roles, Account Status & Security
-- Additive, non-destructive forward migration.
-- IMPORTANT: Does NOT auto-promote existing is_admin = true rows to super_admin.
-- Initial Super Admin assignment must target explicit trusted user UUIDs.
-- ============================================================================

-- 1. Restore independent Full-Screen Launch default price if previously unified
update public.ad_settings
set fullscreen_daily_price_ngn = 5000,
    updated_at = now()
where id = 1
  and fullscreen_daily_price_ngn = 1000;

-- 2. Additive admin role & moderation enforcement columns on public.profiles
alter table public.profiles
  add column if not exists admin_role text
    check (admin_role in ('super_admin', 'moderator', 'support_admin')),
  add column if not exists account_status text not null default 'active'
    check (account_status in ('active', 'suspended', 'banned', 'deleted')),
  add column if not exists suspended_until timestamptz,
  add column if not exists suspension_reason text,
  add column if not exists suspended_by uuid references auth.users(id) on delete set null,
  add column if not exists banned_at timestamptz,
  add column if not exists ban_reason text,
  add column if not exists banned_by uuid references auth.users(id) on delete set null,
  add column if not exists deleted_at timestamptz;

create index if not exists profiles_admin_role_idx
  on public.profiles (admin_role)
  where admin_role is not null;

create index if not exists profiles_account_status_idx
  on public.profiles (account_status);

-- 3. Harden privileged profile columns trigger against client self-elevation
create or replace function public.protect_profile_privileged_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  -- Only SQL migrations, SQL editor (postgres/supabase_admin), and server service_role may alter privileged fields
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
     or old.is_popular_blogger is distinct from new.is_popular_blogger then
    raise exception 'Verification badges and KYC status are administrator-managed.' using errcode = '42501';
  end if;

  return new;
end;
$fn$;

drop trigger if exists trg_protect_profile_privileged_columns on public.profiles;
create trigger trg_protect_profile_privileged_columns
  before update on public.profiles
  for each row execute function public.protect_profile_privileged_columns();

-- 4. Role resolution & admin SQL helpers (SECURITY DEFINER)
create or replace function public.get_admin_role(p_uid uuid default auth.uid())
returns text
language sql
stable
security definer
set search_path = public
as $fn$
  select case
    when p.account_status <> 'active' then null
    when p.admin_role in ('super_admin', 'moderator', 'support_admin') then p.admin_role
    when p.is_admin = true then 'moderator'
    else null
  end
  from public.profiles p
  where p.id = coalesce(p_uid, auth.uid())
  limit 1;
$fn$;

create or replace function public.is_platform_admin(p_uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $fn$
  select public.get_admin_role(p_uid) is not null;
$fn$;

create or replace function public.is_super_admin(p_uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $fn$
  select public.get_admin_role(p_uid) = 'super_admin';
$fn$;

-- Explicit, single-UUID Super Admin provisioning helper (server / SQL editor only)
create or replace function public.provision_super_admin(p_target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if current_user not in ('postgres', 'supabase_admin')
     and coalesce(current_setting('role', true), '') <> 'service_role' then
    raise exception 'Only database administrators or service_role may provision Super Admins.' using errcode = '42501';
  end if;

  if p_target_user_id is null then
    raise exception 'Target user ID is required.' using errcode = '22023';
  end if;

  update public.profiles
  set is_admin = true,
      admin_role = 'super_admin',
      account_status = 'active',
      suspended_until = null,
      suspension_reason = null
  where id = p_target_user_id;

  if not found then
    raise exception 'No profile found for user ID %.', p_target_user_id using errcode = 'P0002';
  end if;
end;
$fn$;

revoke all on function public.provision_super_admin(uuid) from public, anon, authenticated;

-- 5. Centralized Platform Moderation Settings (Super Admin configurable)
create table if not exists public.platform_settings (
  id integer primary key default 1 check (id = 1),
  default_suspension_hours integer not null default 48 check (default_suspension_hours between 1 and 720),
  elevated_report_threshold integer not null default 4 check (elevated_report_threshold >= 2),
  high_priority_report_threshold integer not null default 7 check (high_priority_report_threshold >= 3),
  critical_report_threshold integer not null default 10 check (critical_report_threshold >= 5),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.platform_settings (id)
values (1)
on conflict (id) do nothing;

alter table public.platform_settings enable row level security;

drop policy if exists "Platform admins read settings" on public.platform_settings;
create policy "Platform admins read settings"
  on public.platform_settings for select to authenticated
  using (public.is_platform_admin(auth.uid()));

drop policy if exists "Super admins update settings" on public.platform_settings;
create policy "Super admins update settings"
  on public.platform_settings for update to authenticated
  using (public.is_super_admin(auth.uid()))
  with check (public.is_super_admin(auth.uid()));

grant select on public.platform_settings to authenticated;
grant all on public.platform_settings to service_role;

-- 6. Immutable Admin Activity Logs (append-only)
create table if not exists public.admin_activity_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references auth.users(id) on delete set null,
  admin_role text not null,
  action text not null,
  target_type text,
  target_id text,
  reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_activity_logs_created_idx
  on public.admin_activity_logs (created_at desc);

create index if not exists admin_activity_logs_admin_idx
  on public.admin_activity_logs (admin_id, created_at desc);

create or replace function public.prevent_admin_log_mutation()
returns trigger
language plpgsql
as $fn$
begin
  raise exception 'Admin activity logs are append-only and cannot be modified or deleted.' using errcode = '42501';
end;
$fn$;

drop trigger if exists trg_prevent_admin_log_mutation on public.admin_activity_logs;
create trigger trg_prevent_admin_log_mutation
  before update or delete on public.admin_activity_logs
  for each row execute function public.prevent_admin_log_mutation();

alter table public.admin_activity_logs enable row level security;

drop policy if exists "Platform admins read activity logs" on public.admin_activity_logs;
create policy "Platform admins read activity logs"
  on public.admin_activity_logs for select to authenticated
  using (public.is_platform_admin(auth.uid()));

grant select on public.admin_activity_logs to authenticated;
grant all on public.admin_activity_logs to service_role;

-- 7. Admin Portal Notifications
create table if not exists public.admin_notifications (
  id uuid primary key default gen_random_uuid(),
  target_role text check (target_role in ('super_admin', 'moderator', 'support_admin')),
  target_admin_id uuid references auth.users(id) on delete cascade,
  type text not null,
  severity text not null default 'info' check (severity in ('info', 'warning', 'critical')),
  title text not null,
  body text,
  href text default '/admin-portal',
  is_read boolean not null default false,
  read_by uuid references auth.users(id) on delete set null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists admin_notifications_unread_idx
  on public.admin_notifications (is_read, created_at desc);

alter table public.admin_notifications enable row level security;

drop policy if exists "Platform admins read admin notifications" on public.admin_notifications;
create policy "Platform admins read admin notifications"
  on public.admin_notifications for select to authenticated
  using (
    public.is_platform_admin(auth.uid())
    and (target_admin_id is null or target_admin_id = auth.uid())
    and (
      target_role is null
      or target_role = public.get_admin_role(auth.uid())
      or public.is_super_admin(auth.uid())
    )
  );

grant select on public.admin_notifications to authenticated;
grant all on public.admin_notifications to service_role;
