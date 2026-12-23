-- ============================================================================
-- MOUAU Connect — Migration 058: Allow Marketplace Publishing with Saved Phone
-- Allows sellers with a saved phone_number (or OTP-verified phone) to publish
-- listings without requiring SMS OTP credits until an SMS provider is enabled.
-- ============================================================================

create or replace function public.enforce_marketplace_seller_safety()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_phone_verified boolean := false;
  v_phone_number text := null;
  v_kyc_approved boolean := false;
begin
  if current_user in ('postgres', 'supabase_admin')
     or coalesce(current_setting('role', true), '') = 'service_role' then
    return new;
  end if;

  if new.seller_id is not null then
    select coalesce(phone_verified, false), phone_number, (kyc_status = 'approved')
      into v_phone_verified, v_phone_number, v_kyc_approved
    from public.profiles
    where id = new.seller_id;

    -- Always enforce authoritative seller_verified from admin-approved kyc_status
    new.seller_verified := coalesce(v_kyc_approved, false);

    -- Require either OTP-verified phone or a saved phone number before publishing (drafts remain allowed)
    if new.status = 'published'
       and (tg_op = 'INSERT' or old.status is distinct from 'published')
       and not coalesce(v_phone_verified, false)
       and nullif(trim(coalesce(v_phone_number, '')), '') is null then
      raise exception 'PHONE_VERIFICATION_REQUIRED: Save your phone number before publishing marketplace listings.'
        using errcode = '42501';
    end if;
  else
    new.seller_verified := false;
  end if;

  return new;
end;
$fn$;
