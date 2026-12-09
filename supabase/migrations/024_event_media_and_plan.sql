-- Event media gallery (multiple photos & up to 4 videos) + post-promo pass records
alter table public.events
  add column if not exists media_urls jsonb not null default '[]'::jsonb;

create table if not exists public.listing_passes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  listing_type text not null check (listing_type in ('event', 'accommodation')),
  amount_ngn integer not null,
  reference text not null,
  created_at timestamptz not null default now()
);

alter table public.listing_passes enable row level security;

drop policy if exists "Read own listing passes" on public.listing_passes;
create policy "Read own listing passes"
  on public.listing_passes for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Insert own listing passes" on public.listing_passes;
create policy "Insert own listing passes"
  on public.listing_passes for insert to authenticated
  with check (auth.uid() = user_id);
