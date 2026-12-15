-- ============================================================================
-- MOUAU Connect — Create & Enable Authenticated Business Publishing
-- Self-contained, safe, idempotent, non-destructive forward migration.
-- ============================================================================

-- 1. Create public.businesses if missing in live database
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  owner_id uuid references public.profiles(id) on delete set null,
  name text not null,
  business_type text not null,
  campus_location text not null default 'MOUAU, Umudike',
  address text not null,
  opening_hours text not null,
  price_range text not null,
  rating_avg numeric(2,1),
  specialty text not null,
  description text not null,
  verified boolean default false,
  is_featured boolean default false,
  status text not null default 'published' check (status in ('draft', 'published', 'archived')),
  created_at timestamptz default now()
);

-- 2. Create public.business_menu_items if missing
create table if not exists public.business_menu_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  category text not null default 'Menu',
  price_ngn numeric not null default 0,
  description text
);

-- 3. Allow custom/Other business types when publishing if table pre-existed
alter table public.businesses
  drop constraint if exists businesses_business_type_check;

-- 4. Enable Row Level Security
alter table public.businesses enable row level security;
alter table public.business_menu_items enable row level security;

-- 5. Public read policies
drop policy if exists "Public read published businesses" on public.businesses;
create policy "Public read published businesses"
  on public.businesses for select
  using (status = 'published');

drop policy if exists "Public read business menu items" on public.business_menu_items;
create policy "Public read business menu items"
  on public.business_menu_items for select
  using (
    exists (
      select 1 from public.businesses b
      where b.id = business_menu_items.business_id and b.status = 'published'
    )
  );

-- 6. Owner CRUD policies for businesses and their menu items
drop policy if exists "Owners read own businesses" on public.businesses;
create policy "Owners read own businesses"
  on public.businesses for select to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "Owners create own businesses" on public.businesses;
create policy "Owners create own businesses"
  on public.businesses for insert to authenticated
  with check (auth.uid() = owner_id);

drop policy if exists "Owners update own businesses" on public.businesses;
create policy "Owners update own businesses"
  on public.businesses for update to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "Owners delete own businesses" on public.businesses;
create policy "Owners delete own businesses"
  on public.businesses for delete to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "Owners manage own business menu items" on public.business_menu_items;
create policy "Owners manage own business menu items"
  on public.business_menu_items for all to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = business_menu_items.business_id and b.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.businesses b
      where b.id = business_menu_items.business_id and b.owner_id = auth.uid()
    )
  );

-- 7. Grants
grant select on public.businesses to anon, authenticated;
grant insert, update, delete on public.businesses to authenticated;
grant all on public.businesses to service_role;

grant select on public.business_menu_items to anon, authenticated;
grant insert, update, delete on public.business_menu_items to authenticated;
grant all on public.business_menu_items to service_role;
