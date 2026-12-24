-- ============================================================================
-- MOUAU Connect — Migration 057: Marketplace Safety, Phone OTP & Seller Verification
-- Forward-only, idempotent migration. Do not run without review.
-- ============================================================================

-- 1. Add phone verification columns to profiles (distinct from admin seller verification)
alter table public.profiles
  add column if not exists phone_number text,
  add column if not exists phone_verified boolean not null default false,
  add column if not exists phone_verified_at timestamptz;

create index if not exists profiles_phone_verified_idx
  on public.profiles (phone_verified)
  where phone_verified = true;

-- 2. Extend protect_profile_privileged_columns() so ordinary users CANNOT self-verify phone_verified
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
     or old.is_popular_blogger is distinct from new.is_popular_blogger then
    raise exception 'Verification badges and KYC status are administrator-managed.' using errcode = '42501';
  end if;

  if old.phone_verified is distinct from new.phone_verified
     or old.phone_verified_at is distinct from new.phone_verified_at then
    raise exception 'Phone verification status can only be updated after OTP confirmation.' using errcode = '42501';
  end if;

  -- Changing phone_number resets verification if altered outside service_role
  if old.phone_number is distinct from new.phone_number and old.phone_verified = true then
    raise exception 'Use the phone verification flow to change a verified phone number.' using errcode = '42501';
  end if;

  return new;
end;
$fn$;

drop trigger if exists trg_protect_profile_privileged_columns on public.profiles;
create trigger trg_protect_profile_privileged_columns
  before update on public.profiles
  for each row execute function public.protect_profile_privileged_columns();

-- 3. Server-only Phone Verification OTP table (hashed OTPs, rate-limited, expiring)
create table if not exists public.phone_verification_otps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  phone_e164 text not null,
  otp_hash text not null,
  attempts integer not null default 0,
  max_attempts integer not null default 5,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists phone_verification_otps_user_created_idx
  on public.phone_verification_otps (user_id, created_at desc);

alter table public.phone_verification_otps enable row level security;
revoke all on public.phone_verification_otps from anon, authenticated;
grant all on public.phone_verification_otps to service_role;

-- 4. Allow 'Marketplace Seller' in verification_requests.category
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
      'General Community Member'
    )
  );

-- 5. Enforce server-side phone verification before publishing marketplace listings
--    AND derive seller_verified strictly from profiles.kyc_status = 'approved'
create or replace function public.enforce_marketplace_seller_safety()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_phone_verified boolean := false;
  v_kyc_approved boolean := false;
begin
  if current_user in ('postgres', 'supabase_admin')
     or coalesce(current_setting('role', true), '') = 'service_role' then
    return new;
  end if;

  if new.seller_id is not null then
    select coalesce(phone_verified, false), (kyc_status = 'approved')
      into v_phone_verified, v_kyc_approved
    from public.profiles
    where id = new.seller_id;

    -- Always enforce authoritative seller_verified from admin-approved kyc_status
    new.seller_verified := coalesce(v_kyc_approved, false);

    -- Require OTP-verified phone before publishing (drafts remain allowed)
    if new.status = 'published'
       and (tg_op = 'INSERT' or old.status is distinct from 'published')
       and not coalesce(v_phone_verified, false) then
      raise exception 'PHONE_VERIFICATION_REQUIRED: Verify your phone number via OTP before publishing marketplace listings.'
        using errcode = '42501';
    end if;
  else
    new.seller_verified := false;
  end if;

  return new;
end;
$fn$;

drop trigger if exists trg_enforce_marketplace_seller_safety on public.marketplace_listings;
create trigger trg_enforce_marketplace_seller_safety
  before insert or update on public.marketplace_listings
  for each row execute function public.enforce_marketplace_seller_safety();

-- 6. Prevent duplicate authenticated reports on the same target (database-level safety net)
create unique index if not exists reports_unique_auth_reporter_target_idx
  on public.reports (reporter_id, target_type, target_id)
  where reporter_id is not null;
