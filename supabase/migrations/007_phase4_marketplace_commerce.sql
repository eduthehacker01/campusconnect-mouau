-- ============================================================================
-- MOUAU Connect — Phase 4: Marketplace & Local Commerce Forward Migration
-- Adds seller_username, seller write RLS on marketplace_listings, saved_items
-- wishlist table, and marketplace photo storage bucket.
-- Safe, idempotent, non-destructive.
-- ============================================================================

-- 1. Extend marketplace_listings safely for seller profiles
alter table if exists public.marketplace_listings
  add column if not exists seller_username text;

-- Allow authenticated sellers to view their own non-published (sold/draft) listings,
-- publish new listings, update status/details, and delete their own listings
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

-- 2. Saved Items / Wishlist (extensible across products, jobs, events, services, accommodation)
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

-- 3. Storage bucket for marketplace product images (public read, owner-scoped write)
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
