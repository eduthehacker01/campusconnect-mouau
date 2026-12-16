-- ============================================================================
-- MOUAU Connect — Auto-Approve Paid Adverts & Activate Existing Paid Ads
-- Safe, idempotent, non-destructive forward migration.
-- ============================================================================

-- 1. Allow advertisers to pause and resume their own auto-approved paid ads
create or replace function public.protect_advertisement_privileged_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if current_user in ('postgres', 'supabase_admin')
     or coalesce(current_setting('role', true), '') = 'service_role'
     or public.is_platform_admin(auth.uid()) then
    return new;
  end if;

  if new.advertiser_id is distinct from old.advertiser_id then
    raise exception 'Ownership cannot be reassigned.' using errcode = '42501';
  end if;

  if new.impressions_count is distinct from old.impressions_count
     or new.clicks_count is distinct from old.clicks_count
     or new.payment_reference is distinct from old.payment_reference
     or new.reviewed_by is distinct from old.reviewed_by
     or new.reviewed_at is distinct from old.reviewed_at then
    raise exception 'Campaign metrics, payment verification, and review metadata are server-managed.' using errcode = '42501';
  end if;

  if new.status is distinct from old.status then
    if old.payment_reference is null then
      if new.status not in ('draft', 'pending_payment') then
        raise exception 'Unpaid campaigns cannot skip payment.' using errcode = '42501';
      end if;
    elsif not (
      (old.status = 'active' and new.status = 'paused')
      or (old.status = 'paused' and new.status = 'active' and old.expires_at > now())
    ) then
      raise exception 'Invalid campaign status transition.' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$fn$;

-- 2. Auto-approve any already-paid ads currently sitting in pending_review or paid
update public.advertisements
set status = case
      when starts_at <= now() then 'active'
      else 'approved'
    end,
    reviewed_at = coalesce(reviewed_at, now())
where payment_reference is not null
  and status in ('pending_review', 'paid')
  and expires_at > now();
