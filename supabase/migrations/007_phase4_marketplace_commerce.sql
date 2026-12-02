-- ============================================================================
-- MOUAU Connect — Phase 4: Marketplace & Local Commerce Forward Migration
-- Self-contained & idempotent: ensures marketplace_listings & reports exist,
-- adds seller write RLS, saved_items wishlist table, and marketplace bucket.
-- ============================================================================

-- 1. Ensure marketplace_listings exists (safe no-op if already created in 001)
create table if not exists public.marketplace_listings (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  seller_id uuid references auth.users(id) on delete set null,
  seller_name text not null,
  seller_username text,
  seller_verified boolean default false,
  title text not null,
  category text not null,
  condition text not null default 'Used',
  price_ngn numeric not null default 0,
  campus_location text not null default 'MOUAU, Umudike',
  description text not null,
  image_urls text[] default '{}',
  status text not null default 'published' check (status in ('draft', 'published', 'sold', 'archived')),
  is_featured boolean default false,
  created_at timestamptz default now()
);

alter table public.marketplace_listings
  add column if not exists seller_username text;

alter table public.marketplace_listings enable row level security;

drop policy if exists "Public read published marketplace" on public.marketplace_listings;
create policy "Public read published marketplace"
  on public.marketplace_listings for select
  using (status = 'published');

drop policy if exists "Sellers view own marketplace listings" on public.marketplace_listings;
create policy "Sellers view own marketplace listings"
  on public.marketplace_listings for select to authenticated
  using (auth.uid() = seller_id);

drop policy if exists "Sellers create own marketplace listings" on public.marketplace_listings;
create policy "Sellers create own marketplace listings"
  on public.marketplace_listings for insert to authenticated
  with check (auth.uid() = seller_id);

drop policy if exists "Sellers update own marketplace listings" on public.marketplace_listings;
create policy "Sellers update own marketplace listings"
  on public.marketplace_listings for update to authenticated
  using (auth.uid() = seller_id)
  with check (auth.uid() = seller_id);

drop policy if exists "Sellers delete own marketplace listings" on public.marketplace_listings;
create policy "Sellers delete own marketplace listings"
  on public.marketplace_listings for delete to authenticated
  using (auth.uid() = seller_id);

-- 2. Ensure reports table exists (safe no-op if already created in 001)
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users(id) on delete set null,
  target_type text not null,
  target_id text not null,
  reason text not null,
  details text,
  status text not null default 'open' check (status in ('open', 'reviewed', 'dismissed')),
  created_at timestamptz default now()
);

alter table public.reports enable row level security;

drop policy if exists "Authenticated users can create reports" on public.reports;
create policy "Authenticated users can create reports"
  on public.reports for insert to authenticated
  with check (auth.uid() = reporter_id);

-- 3. Saved Items / Wishlist
create table if not exists public.saved_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_type text not null default 'product',
  item_slug text not null,
  item_title text not null,
  item_price_text text,
  item_href text not null,
  created_at timestamptz not null default now()
);

create unique index if not exists saved_items_unique_idx
  on public.saved_items (user_id, item_type, item_slug);

create index if not exists saved_items_user_created_idx
  on public.saved_items (user_id, created_at desc);

alter table public.saved_items enable row level security;

drop policy if exists "Users view own saved items" on public.saved_items;
create policy "Users view own saved items"
  on public.saved_items for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users save items" on public.saved_items;
create policy "Users save items"
  on public.saved_items for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users remove own saved items" on public.saved_items;
create policy "Users remove own saved items"
  on public.saved_items for delete to authenticated
  using (auth.uid() = user_id);

-- 4. Storage bucket for marketplace product images
insert into storage.buckets (id, name, public)
values ('marketplace', 'marketplace', true)
on conflict (id) do nothing;

drop policy if exists "Public read marketplace images" on storage.objects;
create policy "Public read marketplace images"
  on storage.objects for select
  using (bucket_id = 'marketplace');

drop policy if exists "Sellers upload own marketplace images" on storage.objects;
create policy "Sellers upload own marketplace images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'marketplace' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Sellers delete own marketplace images" on storage.objects;
create policy "Sellers delete own marketplace images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'marketplace' and (storage.foldername(name))[1] = auth.uid()::text);
