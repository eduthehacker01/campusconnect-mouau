-- ============================================================================
-- MOUAU Connect — Paid Advertising System, Centralized Pricing & Admin Controls
-- Safe, idempotent, non-destructive forward migration.
-- ============================================================================

-- 1. Admin flag on profiles (protected from self-elevation via trigger)
alter table public.profiles
  add column if not exists is_admin boolean not null default false;

create or replace function public.is_platform_admin(p_uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $fn$
  select exists (
    select 1
    from public.profiles
    where id = coalesce(p_uid, auth.uid())
      and is_admin = true
  );
$fn$;

create or replace function public.protect_profile_privileged_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  -- Allow SQL editor / service_role / postgres migrations
  if current_user in ('postgres', 'supabase_admin')
     or coalesce(current_setting('role', true), '') = 'service_role' then
    return new;
  end if;

  if old.is_admin is distinct from new.is_admin then
    raise exception 'Only administrators may update admin privileges.' using errcode = '42501';
  end if;

  return new;
end;
$fn$;

drop trigger if exists trg_protect_profile_privileged_columns on public.profiles;
create trigger trg_protect_profile_privileged_columns
  before update on public.profiles
  for each row execute function public.protect_profile_privileged_columns();

-- 2. Centralized advertising pricing & placement settings (admin-configurable)
create table if not exists public.ad_settings (
  id integer primary key default 1 check (id = 1),
  standard_daily_price_ngn integer not null default 1000 check (standard_daily_price_ngn >= 100),
  fullscreen_daily_price_ngn integer not null default 5000 check (fullscreen_daily_price_ngn >= 500),
  min_duration_days integer not null default 1 check (min_duration_days >= 1),
  max_duration_days integer not null default 30 check (max_duration_days <= 90),
  launch_frequency_hours integer not null default 24 check (launch_frequency_hours >= 1 and launch_frequency_hours <= 168),
  launch_countdown_seconds integer not null default 5 check (launch_countdown_seconds >= 3 and launch_countdown_seconds <= 15),
  standard_enabled boolean not null default true,
  fullscreen_enabled boolean not null default true,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint ad_settings_duration_bounds_chk check (max_duration_days >= min_duration_days)
);

insert into public.ad_settings (id)
values (1)
on conflict (id) do nothing;

alter table public.ad_settings enable row level security;

drop policy if exists "Public read ad settings" on public.ad_settings;
create policy "Public read ad settings"
  on public.ad_settings for select
  using (true);

drop policy if exists "Admins update ad settings" on public.ad_settings;
create policy "Admins update ad settings"
  on public.ad_settings for update to authenticated
  using (public.is_platform_admin(auth.uid()))
  with check (public.is_platform_admin(auth.uid()));

grant select on public.ad_settings to anon, authenticated;
grant all on public.ad_settings to service_role;

-- 3. Advertisements / Campaigns table
create table if not exists public.advertisements (
  id uuid primary key default gen_random_uuid(),
  advertiser_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 3 and 140),
  advertiser_name text not null check (char_length(trim(advertiser_name)) between 2 and 100),
  description text not null check (char_length(trim(description)) between 10 and 600),
  category text not null default 'General Business',
  format text not null default 'standard' check (format in ('standard', 'fullscreen')),
  placements text[] not null default array['homepage', 'marketplace', 'food', 'services', 'events', 'explore']::text[],
  target_locations text[] not null default array['All Locations']::text[],
  target_audience text not null default 'All MOUAU Community',
  cta_label text not null default 'Learn More',
  destination_url text,
  contact_info text not null,
  image_url text not null,
  logo_url text,
  supporting_images text[] not null default '{}'::text[],
  status text not null default 'draft' check (
    status in (
      'draft',
      'pending_payment',
      'paid',
      'pending_review',
      'approved',
      'rejected',
      'active',
      'paused',
      'completed',
      'expired'
    )
  ),
  rejection_reason text,
  payment_reference text,
  amount_ngn integer not null default 0 check (amount_ngn >= 0),
  duration_days integer not null default 1 check (duration_days >= 1 and duration_days <= 90),
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '1 day'),
  impressions_count integer not null default 0 check (impressions_count >= 0),
  clicks_count integer not null default 0 check (clicks_count >= 0),
  agreed_to_terms boolean not null default false,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists advertisements_public_delivery_idx
  on public.advertisements (format, status, starts_at, expires_at);

create index if not exists advertisements_advertiser_idx
  on public.advertisements (advertiser_id, created_at desc);

drop trigger if exists trg_advertisements_updated_at on public.advertisements;
create trigger trg_advertisements_updated_at
  before update on public.advertisements
  for each row execute function public.set_updated_at();

-- Prevent advertisers from approving their own ads or faking payment/metrics on direct table updates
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
    -- Paid campaigns may only be paused or resumed if previously active/paused; unpaid campaigns stay draft/pending_payment
    if old.payment_reference is null then
      if new.status not in ('draft', 'pending_payment') then
        raise exception 'Unpaid campaigns cannot skip payment and review.' using errcode = '42501';
      end if;
    elsif not (
      (old.status = 'active' and new.status = 'paused')
      or (old.status = 'paused' and new.status = 'active' and old.reviewed_by is not null and old.expires_at > now())
    ) then
      raise exception 'Only platform administrators can approve, reject, or transition campaign status.' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$fn$;

drop trigger if exists trg_protect_advertisement_privileged_columns on public.advertisements;
create trigger trg_protect_advertisement_privileged_columns
  before update on public.advertisements
  for each row execute function public.protect_advertisement_privileged_columns();

alter table public.advertisements enable row level security;

drop policy if exists "Public read approved active advertisements" on public.advertisements;
create policy "Public read approved active advertisements"
  on public.advertisements for select
  using (
    payment_reference is not null
    and status in ('approved', 'active')
    and starts_at <= now()
    and expires_at > now()
  );

drop policy if exists "Advertisers read own advertisements" on public.advertisements;
create policy "Advertisers read own advertisements"
  on public.advertisements for select to authenticated
  using (auth.uid() = advertiser_id or public.is_platform_admin(auth.uid()));

drop policy if exists "Advertisers create draft campaigns" on public.advertisements;
create policy "Advertisers create draft campaigns"
  on public.advertisements for insert to authenticated
  with check (
    auth.uid() = advertiser_id
    and agreed_to_terms = true
    and payment_reference is null
    and status in ('draft', 'pending_payment')
  );

drop policy if exists "Advertisers update own campaigns" on public.advertisements;
create policy "Advertisers update own campaigns"
  on public.advertisements for update to authenticated
  using (auth.uid() = advertiser_id or public.is_platform_admin(auth.uid()))
  with check (auth.uid() = advertiser_id or public.is_platform_admin(auth.uid()));

drop policy if exists "Advertisers delete unpaid drafts" on public.advertisements;
create policy "Advertisers delete unpaid drafts"
  on public.advertisements for delete to authenticated
  using (
    (auth.uid() = advertiser_id and payment_reference is null and status in ('draft', 'pending_payment'))
    or public.is_platform_admin(auth.uid())
  );

grant select on public.advertisements to anon, authenticated;
grant insert, update, delete on public.advertisements to authenticated;
grant all on public.advertisements to service_role;

-- 4. Server-verified Paystack ad payment ledger
create table if not exists public.ad_payments (
  reference text primary key,
  ad_id uuid not null references public.advertisements(id) on delete cascade,
  advertiser_id uuid not null references auth.users(id) on delete cascade,
  amount_kobo integer not null check (amount_kobo > 0),
  status text not null,
  paid_at timestamptz not null default now()
);

create index if not exists ad_payments_advertiser_idx
  on public.ad_payments (advertiser_id, paid_at desc);

alter table public.ad_payments enable row level security;

drop policy if exists "Read own ad payments" on public.ad_payments;
create policy "Read own ad payments"
  on public.ad_payments for select to authenticated
  using (auth.uid() = advertiser_id or public.is_platform_admin(auth.uid()));

grant select on public.ad_payments to authenticated;
grant all on public.ad_payments to service_role;

-- 5. Full-screen launch frequency control for authenticated accounts
create table if not exists public.ad_launch_views (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_ad_id uuid references public.advertisements(id) on delete set null,
  last_shown_at timestamptz not null default now()
);

alter table public.ad_launch_views enable row level security;

drop policy if exists "Users manage own launch ad frequency" on public.ad_launch_views;
create policy "Users manage own launch ad frequency"
  on public.ad_launch_views for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update on public.ad_launch_views to authenticated;
grant all on public.ad_launch_views to service_role;

-- 6. Real ad metrics event table (only written by server)
create table if not exists public.ad_events (
  id uuid primary key default gen_random_uuid(),
  ad_id uuid not null references public.advertisements(id) on delete cascade,
  event_type text not null check (event_type in ('impression', 'click')),
  placement text not null default 'homepage',
  viewer_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists ad_events_ad_type_idx
  on public.ad_events (ad_id, event_type, created_at desc);

alter table public.ad_events enable row level security;
grant all on public.ad_events to service_role;

-- 7. Support reporting advertisements in public.reports
drop index if exists public.reports_unique_user_ad_idx;

create unique index if not exists reports_unique_user_ad_idx
  on public.reports (reporter_id, target_type, target_id)
  where reporter_id is not null and target_type = 'advertisement';

-- 8. Storage bucket for advertiser creatives (5MB max)
insert into storage.buckets (id, name, public)
values ('ad-creatives', 'ad-creatives', true)
on conflict (id) do update set public = true;

drop policy if exists "Public read ad creatives" on storage.objects;
create policy "Public read ad creatives"
  on storage.objects for select
  using (bucket_id = 'ad-creatives');

drop policy if exists "Advertisers upload own ad creatives" on storage.objects;
create policy "Advertisers upload own ad creatives"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'ad-creatives'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Advertisers delete own ad creatives" on storage.objects;
create policy "Advertisers delete own ad creatives"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'ad-creatives'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
