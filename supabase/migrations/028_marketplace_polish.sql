-- ============================================================================
-- MOUAU Connect — Marketplace Polish (Ratings, Sold Item Access, Duplicate Reports, Listing Fee Credits)
-- ============================================================================

-- 1. Support optional 1-5 star rating on seller_reviews
alter table public.seller_reviews
  add column if not exists rating integer check (rating between 1 and 5);

-- 2. Allow buyers to open direct links to sold listings (so Saved/Inbox show "Sold" instead of 404)
drop policy if exists "Public read published marketplace" on public.marketplace_listings;
create policy "Public read published marketplace"
  on public.marketplace_listings for select
  using (status in ('published', 'sold'));

-- 3. Prevent duplicate Marketplace listing reports from the same authenticated user on the same target
create unique index if not exists reports_unique_user_target_idx
  on public.reports (reporter_id, target_type, target_id)
  where reporter_id is not null and target_type in ('marketplace', 'marketplace_listing');

drop policy if exists "Users view own reports" on public.reports;
create policy "Users view own reports"
  on public.reports for select to authenticated
  using (auth.uid() = reporter_id);

-- 4. Marketplace listing fee credits & Paystack payment ledger (first 2 listings free per user)
create table if not exists public.marketplace_listing_credits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  credits_remaining integer not null default 0 check (credits_remaining >= 0),
  last_reference text,
  updated_at timestamptz not null default now()
);

create table if not exists public.marketplace_payments (
  reference text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount_kobo integer not null,
  status text not null,
  paid_at timestamptz not null default now()
);

create index if not exists marketplace_payments_user_idx
  on public.marketplace_payments (user_id, paid_at desc);

alter table public.marketplace_listing_credits enable row level security;
alter table public.marketplace_payments enable row level security;

-- Users can read their own credits & payments only; server service_role writes them after Paystack verify.
drop policy if exists "Read own marketplace credits" on public.marketplace_listing_credits;
create policy "Read own marketplace credits"
  on public.marketplace_listing_credits for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Read own marketplace payments" on public.marketplace_payments;
create policy "Read own marketplace payments"
  on public.marketplace_payments for select to authenticated
  using (auth.uid() = user_id);

grant select on public.marketplace_listing_credits to authenticated;
grant select on public.marketplace_payments to authenticated;
grant all on public.marketplace_listing_credits to service_role;
grant all on public.marketplace_payments to service_role;

-- 5. Enforce 2 free listings per user on publish (editing or marking sold never consumes another credit)
create or replace function public.enforce_marketplace_listing_quota()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_used_count integer;
begin
  if new.status <> 'published' then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.status in ('published', 'sold') then
    return new;
  end if;

  if new.seller_id is null then
    return new;
  end if;

  select count(*)::integer
    into v_used_count
  from public.marketplace_listings
  where seller_id = new.seller_id
    and id <> new.id
    and status in ('published', 'sold');

  if coalesce(v_used_count, 0) < 2 then
    return new;
  end if;

  update public.marketplace_listing_credits
     set credits_remaining = credits_remaining - 1,
         updated_at = now()
   where user_id = new.seller_id
     and credits_remaining > 0;

  if not found then
    raise exception 'MARKETPLACE_PAYMENT_REQUIRED: Your first 2 listings are free. Pay the listing fee before publishing additional items.';
  end if;

  return new;
end;
$fn$;

drop trigger if exists trg_enforce_marketplace_listing_quota on public.marketplace_listings;
create trigger trg_enforce_marketplace_listing_quota
  before insert or update of status on public.marketplace_listings
  for each row execute function public.enforce_marketplace_listing_quota();
