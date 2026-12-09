-- ============================================================================
-- MOUAU Connect — Marketplace Seller Reviews & Milestone Stars (30/60/90/120/150)
-- One review per buyer per seller_key; seller star tier is derived from
-- total review count: 30=1★, 60=2★, 90=3★, 120=4★, 150+=5★.
-- ============================================================================

create table if not exists public.seller_reviews (
  id uuid primary key default gen_random_uuid(),
  seller_key text not null,
  seller_id uuid references auth.users(id) on delete set null,
  seller_name text not null,
  reviewer_id uuid not null references auth.users(id) on delete cascade,
  reviewer_name text not null,
  listing_slug text,
  comment text not null check (char_length(trim(comment)) >= 3 and char_length(comment) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (seller_key, reviewer_id),
  check (seller_id is null or seller_id <> reviewer_id)
);

create index if not exists seller_reviews_key_created_idx
  on public.seller_reviews (seller_key, created_at desc);

alter table public.seller_reviews enable row level security;

drop policy if exists "Public read seller reviews" on public.seller_reviews;
create policy "Public read seller reviews"
  on public.seller_reviews for select
  using (true);

drop policy if exists "Authenticated users submit own seller review" on public.seller_reviews;
create policy "Authenticated users submit own seller review"
  on public.seller_reviews for insert to authenticated
  with check (
    auth.uid() = reviewer_id
    and (seller_id is null or seller_id <> auth.uid())
  );

drop policy if exists "Users update own seller review" on public.seller_reviews;
create policy "Users update own seller review"
  on public.seller_reviews for update to authenticated
  using (auth.uid() = reviewer_id)
  with check (auth.uid() = reviewer_id);

drop policy if exists "Users delete own seller review" on public.seller_reviews;
create policy "Users delete own seller review"
  on public.seller_reviews for delete to authenticated
  using (auth.uid() = reviewer_id);

grant select on public.seller_reviews to anon, authenticated;
grant insert, update, delete on public.seller_reviews to authenticated;
grant all on public.seller_reviews to service_role;
