-- ============================================================================
-- MOUAU Connect — Admin Portal Complete Suite (Migration 053)
-- Additive, non-destructive forward migration. Safe to re-run (idempotent).
-- Prerequisite: Run 052_admin_portal_phase2_roles_and_audit.sql before 053.
-- NOTE: Does NOT delete existing data or auto-promote any users to Super Admin.
-- ============================================================================

-- 1. Extend public.platform_settings for full Admin Portal System Settings
alter table public.platform_settings
  add column if not exists auto_flag_on_critical_reports boolean not null default true,
  add column if not exists require_deletion_reason boolean not null default true,
  add column if not exists appeals_enabled boolean not null default true,
  add column if not exists verification_auto_notify boolean not null default true,
  add column if not exists moderation_reasons jsonb not null default '["Spam","Scam","Harassment","Inappropriate content","Fraudulent information","Duplicate listing","Community guideline violation","Other"]'::jsonb;

-- 2. Extend public.reports for central moderation, assignment, reporter/reported resolution & deduplication
alter table public.reports
  add column if not exists reported_user_id uuid references auth.users(id) on delete set null,
  add column if not exists target_title text,
  add column if not exists is_guest_report boolean not null default false,
  add column if not exists reporter_fingerprint text,
  add column if not exists assigned_to uuid references auth.users(id) on delete set null,
  add column if not exists internal_notes text,
  add column if not exists decision_note text,
  add column if not exists resolved_by uuid references auth.users(id) on delete set null,
  add column if not exists resolved_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

alter table public.reports
  drop constraint if exists reports_status_check;

alter table public.reports
  add constraint reports_status_check check (
    status in (
      'open',
      'pending',
      'under_review',
      'reviewed',
      'resolved',
      'dismissed',
      'rejected',
      'escalated'
    )
  );

create index if not exists reports_reported_user_status_idx
  on public.reports (reported_user_id, status, created_at desc);

create index if not exists reports_status_created_idx
  on public.reports (status, created_at desc);

create index if not exists reports_target_idx
  on public.reports (target_type, target_id, created_at desc);

drop trigger if exists trg_reports_updated_at on public.reports;
create trigger trg_reports_updated_at
  before update on public.reports
  for each row execute function public.set_updated_at();

alter table public.reports enable row level security;

drop policy if exists "Platform admins read all reports" on public.reports;
create policy "Platform admins read all reports"
  on public.reports for select to authenticated
  using (public.is_platform_admin(auth.uid()) or auth.uid() = reporter_id);

drop policy if exists "Platform admins update all reports" on public.reports;
create policy "Platform admins update all reports"
  on public.reports for update to authenticated
  using (public.is_platform_admin(auth.uid()))
  with check (public.is_platform_admin(auth.uid()));

-- 3. Extend public.dating_reports so dating reports integrate seamlessly into Reports & Complaints
alter table public.dating_reports
  add column if not exists details text,
  add column if not exists status text not null default 'pending',
  add column if not exists assigned_to uuid references auth.users(id) on delete set null,
  add column if not exists internal_notes text,
  add column if not exists decision_note text,
  add column if not exists resolved_by uuid references auth.users(id) on delete set null,
  add column if not exists resolved_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

alter table public.dating_reports
  drop constraint if exists dating_reports_status_check;

alter table public.dating_reports
  add constraint dating_reports_status_check check (
    status in ('open', 'pending', 'under_review', 'reviewed', 'resolved', 'dismissed', 'rejected', 'escalated')
  );

create index if not exists dating_reports_reported_status_idx
  on public.dating_reports (reported_user, status, created_at desc);

drop trigger if exists trg_dating_reports_updated_at on public.dating_reports;
create trigger trg_dating_reports_updated_at
  before update on public.dating_reports
  for each row execute function public.set_updated_at();

drop policy if exists "Platform admins manage dating reports" on public.dating_reports;
create policy "Platform admins manage dating reports"
  on public.dating_reports for all to authenticated
  using (public.is_platform_admin(auth.uid()))
  with check (public.is_platform_admin(auth.uid()));

-- 4. User Warnings history table
create table if not exists public.user_warnings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  issued_by uuid references auth.users(id) on delete set null,
  admin_role text not null,
  reason text not null,
  notes text,
  related_report_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists user_warnings_user_created_idx
  on public.user_warnings (user_id, created_at desc);

alter table public.user_warnings enable row level security;

drop policy if exists "Users read own warnings or admins read all" on public.user_warnings;
create policy "Users read own warnings or admins read all"
  on public.user_warnings for select to authenticated
  using (auth.uid() = user_id or public.is_platform_admin(auth.uid()));

grant select on public.user_warnings to authenticated;
grant all on public.user_warnings to service_role;

-- 5. Appeals Centre table (suspensions, bans, content removal, verification decisions)
create table if not exists public.moderation_appeals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  appeal_type text not null check (appeal_type in ('suspension', 'ban', 'content_removal', 'verification')),
  target_table text,
  target_id text,
  original_reason text,
  explanation text not null check (char_length(trim(explanation)) >= 10),
  supporting_info text,
  status text not null default 'pending' check (status in ('pending', 'under_review', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  decision_note text,
  action_taken text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists moderation_appeals_status_idx
  on public.moderation_appeals (status, created_at desc);

create index if not exists moderation_appeals_user_idx
  on public.moderation_appeals (user_id, created_at desc);

drop trigger if exists trg_moderation_appeals_updated_at on public.moderation_appeals;
create trigger trg_moderation_appeals_updated_at
  before update on public.moderation_appeals
  for each row execute function public.set_updated_at();

alter table public.moderation_appeals enable row level security;

drop policy if exists "Users view own appeals or admins read all" on public.moderation_appeals;
create policy "Users view own appeals or admins read all"
  on public.moderation_appeals for select to authenticated
  using (auth.uid() = user_id or public.is_platform_admin(auth.uid()));

drop policy if exists "Users submit pending appeals" on public.moderation_appeals;
create policy "Users submit pending appeals"
  on public.moderation_appeals for insert to authenticated
  with check (
    auth.uid() = user_id
    and status = 'pending'
    and reviewed_by is null
    and decision_note is null
  );

grant select, insert on public.moderation_appeals to authenticated;
grant all on public.moderation_appeals to service_role;

-- 6. Verification Requests audit enhancements
alter table public.verification_requests
  add column if not exists reviewer_id uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists revoked_at timestamptz,
  add column if not exists revoked_by uuid references auth.users(id) on delete set null,
  add column if not exists revocation_reason text;

alter table public.verification_requests
  drop constraint if exists verification_requests_status_check;

alter table public.verification_requests
  add constraint verification_requests_status_check check (
    status in ('pending', 'under_review', 'info_requested', 'approved', 'rejected', 'revoked')
  );

alter table public.verification_requests
  drop constraint if exists verification_requests_category_check;

alter table public.verification_requests
  add constraint verification_requests_category_check check (
    category in (
      'MOUAU Student',
      'MOUAU Graduate/Alumni',
      'Business Owner',
      'Service Provider',
      'Blogger',
      'General Community Member'
    )
  );

-- 7. Content Moderation & Reversible Archive across existing content tables
create table if not exists public.content_moderation_archive (
  id uuid primary key default gen_random_uuid(),
  target_table text not null,
  target_id text not null,
  owner_id uuid references auth.users(id) on delete set null,
  title_preview text,
  original_status text,
  moderation_action text not null check (moderation_action in ('removed', 'unpublished', 'archived', 'restored')),
  reason text not null,
  moderator_id uuid references auth.users(id) on delete set null,
  moderator_role text not null,
  snapshot jsonb not null default '{}'::jsonb,
  restored_at timestamptz,
  restored_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists content_moderation_archive_target_idx
  on public.content_moderation_archive (target_table, target_id, created_at desc);

create index if not exists content_moderation_archive_created_idx
  on public.content_moderation_archive (created_at desc);

alter table public.content_moderation_archive enable row level security;

drop policy if exists "Platform admins read content archive" on public.content_moderation_archive;
create policy "Platform admins read content archive"
  on public.content_moderation_archive for select to authenticated
  using (public.is_platform_admin(auth.uid()));

grant select on public.content_moderation_archive to authenticated;
grant all on public.content_moderation_archive to service_role;

-- Allow soft-archive / removed status cleanly on status-based tables without breaking existing rows
alter table public.events
  add column if not exists archived_at timestamptz,
  add column if not exists archived_reason text,
  add column if not exists archived_by uuid references auth.users(id) on delete set null;
alter table public.events drop constraint if exists events_status_check;
alter table public.events add constraint events_status_check
  check (status in ('draft', 'published', 'cancelled', 'past', 'archived', 'removed'));

alter table public.marketplace_listings drop constraint if exists marketplace_listings_status_check;
alter table public.marketplace_listings add constraint marketplace_listings_status_check
  check (status in ('draft', 'published', 'sold', 'archived', 'removed'));

alter table public.jobs drop constraint if exists jobs_status_check;
alter table public.jobs add constraint jobs_status_check
  check (status in ('draft', 'published', 'closed', 'archived', 'removed'));

alter table public.services drop constraint if exists services_status_check;
alter table public.services add constraint services_status_check
  check (status in ('draft', 'published', 'paused', 'archived', 'removed'));

alter table public.accommodations drop constraint if exists accommodations_status_check;
alter table public.accommodations add constraint accommodations_status_check
  check (status in ('draft', 'published', 'taken', 'archived', 'removed'));

alter table public.opportunities drop constraint if exists opportunities_status_check;
alter table public.opportunities add constraint opportunities_status_check
  check (status in ('draft', 'published', 'expired', 'closed', 'archived', 'removed'));

alter table public.blog_articles drop constraint if exists blog_articles_status_check;
alter table public.blog_articles add constraint blog_articles_status_check
  check (status in ('draft', 'published', 'archived', 'removed'));

alter table public.lost_and_found_items drop constraint if exists lost_and_found_items_status_check;
alter table public.lost_and_found_items add constraint lost_and_found_items_status_check
  check (status in ('published', 'resolved', 'archived', 'removed'));

alter table public.businesses drop constraint if exists businesses_status_check;
alter table public.businesses add constraint businesses_status_check
  check (status in ('draft', 'published', 'archived', 'removed'));

-- Soft-moderation columns on tables that previously had no `status` column
alter table public.communities
  add column if not exists moderation_status text not null default 'active' check (moderation_status in ('active', 'archived', 'removed')),
  add column if not exists archived_at timestamptz,
  add column if not exists archived_reason text,
  add column if not exists archived_by uuid references auth.users(id) on delete set null;

alter table public.community_posts
  add column if not exists moderation_status text not null default 'active' check (moderation_status in ('active', 'archived', 'removed')),
  add column if not exists archived_at timestamptz,
  add column if not exists archived_reason text,
  add column if not exists archived_by uuid references auth.users(id) on delete set null;

alter table public.community_post_comments
  add column if not exists moderation_status text not null default 'active' check (moderation_status in ('active', 'archived', 'removed')),
  add column if not exists archived_at timestamptz,
  add column if not exists archived_reason text,
  add column if not exists archived_by uuid references auth.users(id) on delete set null;

alter table public.dating_profiles
  add column if not exists moderation_status text not null default 'active' check (moderation_status in ('active', 'archived', 'removed')),
  add column if not exists archived_at timestamptz,
  add column if not exists archived_reason text,
  add column if not exists archived_by uuid references auth.users(id) on delete set null;

-- Update public SELECT policies on community / dating tables to hide moderated items cleanly while preserving privacy rules from 045/018
drop policy if exists "Public read communities" on public.communities;
create policy "Public read communities"
  on public.communities for select
  using (is_public = true and moderation_status = 'active');

drop policy if exists "Public read community posts" on public.community_posts;
create policy "Public read community posts"
  on public.community_posts for select
  using (
    moderation_status = 'active'
    and exists (
      select 1 from public.communities c
      where c.slug = community_posts.community_slug
        and c.is_public = true
        and c.moderation_status = 'active'
    )
  );

drop policy if exists "Public read post comments" on public.community_post_comments;
create policy "Public read post comments"
  on public.community_post_comments for select
  using (
    moderation_status = 'active'
    and exists (
      select 1
      from public.community_posts p
      join public.communities c on c.slug = p.community_slug
      where p.id = community_post_comments.post_id
        and p.moderation_status = 'active'
        and c.is_public = true
        and c.moderation_status = 'active'
    )
  );

drop policy if exists "Dating profiles readable" on public.dating_profiles;
create policy "Dating profiles readable"
  on public.dating_profiles for select to authenticated
  using (
    auth.uid() = user_id
    or (is_visible = true and moderation_status = 'active')
  );

-- 8. Server-side auto-expiry function for 48-hour suspensions
create or replace function public.refresh_user_suspension_state(p_uid uuid default auth.uid())
returns text
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_status text;
  v_until timestamptz;
begin
  if p_uid is null then
    return 'active';
  end if;

  select account_status, suspended_until
  into v_status, v_until
  from public.profiles
  where id = p_uid;

  if not found then
    return 'active';
  end if;

  if v_status = 'suspended' and v_until is not null and v_until <= now() then
    update public.profiles
    set account_status = 'active',
        suspended_until = null,
        suspension_reason = null,
        updated_at = now()
    where id = p_uid;
    return 'active';
  end if;

  return coalesce(v_status, 'active');
end;
$fn$;

grant execute on function public.refresh_user_suspension_state(uuid) to authenticated, service_role;

-- Update get_admin_role to auto-respect expired suspension timestamps reliably
create or replace function public.get_admin_role(p_uid uuid default auth.uid())
returns text
language sql
stable
security definer
set search_path = public
as $fn$
  select case
    when p.account_status in ('banned', 'deleted') then null
    when p.account_status = 'suspended' and (p.suspended_until is null or p.suspended_until > now()) then null
    when p.admin_role in ('super_admin', 'moderator', 'support_admin') then p.admin_role
    when p.is_admin = true then 'moderator'
    else null
  end
  from public.profiles p
  where p.id = coalesce(p_uid, auth.uid())
  limit 1;
$fn$;
