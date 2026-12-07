-- ============================================================================
-- MOUAU Connect — Dating section (18+, paid monthly entry fee)
-- Self-contained forward migration. Safe to re-run.
-- Access is granted ONLY by the server after Paystack verifies a payment
-- (service role). Browsers can never write public.dating_access directly.
-- ============================================================================

-- 1. Paid access (one row per user, extended by 30 days per successful payment)
create table if not exists public.dating_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  paid_until timestamptz not null,
  last_reference text,
  updated_at timestamptz not null default now()
);

-- 2. Payment ledger (reference is unique so a payment can never be applied twice)
create table if not exists public.dating_payments (
  reference text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount_kobo integer not null,
  status text not null,
  paid_at timestamptz not null default now()
);

create index if not exists dating_payments_user_idx
  on public.dating_payments (user_id, paid_at desc);

-- 3. Access check helper (security definer so policies can call it safely)
create or replace function public.has_dating_access(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as '
  select exists (
    select 1 from public.dating_access
    where user_id = uid and paid_until > now()
  );
';

grant execute on function public.has_dating_access(uuid) to authenticated;

-- 4. Dating profiles
create table if not exists public.dating_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) between 2 and 40),
  age integer not null check (age between 18 and 70),
  gender text not null check (gender in ('Man', 'Woman', 'Non-binary')),
  interested_in text not null check (interested_in in ('Men', 'Women', 'Everyone')),
  location text,
  bio text check (bio is null or char_length(bio) <= 300),
  interests text[] not null default '{}',
  photo_url text,
  is_visible boolean not null default true,
  confirmed_18 boolean not null default false check (confirmed_18 = true),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Likes (a match = two people who liked each other)
create table if not exists public.dating_likes (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references auth.users(id) on delete cascade,
  to_user uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (from_user, to_user),
  check (from_user <> to_user)
);

create index if not exists dating_likes_to_user_idx on public.dating_likes (to_user);

-- 6. Reports (reviewed manually by the MOUAU Connect team)
create table if not exists public.dating_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reported_user uuid not null references auth.users(id) on delete cascade,
  reason text not null,
  created_at timestamptz not null default now()
);

-- 7. Row Level Security
alter table public.dating_access enable row level security;
alter table public.dating_payments enable row level security;
alter table public.dating_profiles enable row level security;
alter table public.dating_likes enable row level security;
alter table public.dating_reports enable row level security;

-- Access + payments: read your own only. NO insert/update policies on purpose.
drop policy if exists "Read own dating access" on public.dating_access;
create policy "Read own dating access"
  on public.dating_access for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Read own dating payments" on public.dating_payments;
create policy "Read own dating payments"
  on public.dating_payments for select to authenticated
  using (auth.uid() = user_id);

-- Profiles: you can always see yours; other visible profiles need paid access.
drop policy if exists "Dating profiles readable" on public.dating_profiles;
create policy "Dating profiles readable"
  on public.dating_profiles for select to authenticated
  using (
    auth.uid() = user_id
    or (is_visible and public.has_dating_access(auth.uid()))
  );

drop policy if exists "Create own dating profile when paid" on public.dating_profiles;
create policy "Create own dating profile when paid"
  on public.dating_profiles for insert to authenticated
  with check (auth.uid() = user_id and public.has_dating_access(auth.uid()));

drop policy if exists "Update own dating profile when paid" on public.dating_profiles;
create policy "Update own dating profile when paid"
  on public.dating_profiles for update to authenticated
  using (auth.uid() = user_id and public.has_dating_access(auth.uid()))
  with check (auth.uid() = user_id and public.has_dating_access(auth.uid()));

drop policy if exists "Delete own dating profile" on public.dating_profiles;
create policy "Delete own dating profile"
  on public.dating_profiles for delete to authenticated
  using (auth.uid() = user_id);

-- Likes: see likes you sent or received; send only while paid.
drop policy if exists "Read own dating likes" on public.dating_likes;
create policy "Read own dating likes"
  on public.dating_likes for select to authenticated
  using (auth.uid() = from_user or auth.uid() = to_user);

drop policy if exists "Send dating like when paid" on public.dating_likes;
create policy "Send dating like when paid"
  on public.dating_likes for insert to authenticated
  with check (auth.uid() = from_user and public.has_dating_access(auth.uid()));

drop policy if exists "Remove own dating like" on public.dating_likes;
create policy "Remove own dating like"
  on public.dating_likes for delete to authenticated
  using (auth.uid() = from_user);

-- Reports: file your own reports only.
drop policy if exists "File dating report" on public.dating_reports;
create policy "File dating report"
  on public.dating_reports for insert to authenticated
  with check (auth.uid() = reporter_id);

-- 8. Matches RPC (reveals a matched person's username only to the matched user)
create or replace function public.get_dating_matches()
returns table (
  user_id uuid,
  display_name text,
  age integer,
  photo_url text,
  username text,
  matched_at timestamptz
)
language sql
stable
security definer
set search_path = public
as '
  select
    p.user_id,
    p.display_name,
    p.age,
    p.photo_url,
    pr.username,
    greatest(l1.created_at, l2.created_at) as matched_at
  from public.dating_likes l1
  join public.dating_likes l2
    on l2.from_user = l1.to_user and l2.to_user = l1.from_user
  join public.dating_profiles p on p.user_id = l1.to_user
  left join public.profiles pr on pr.id = l1.to_user
  where l1.from_user = auth.uid()
    and public.has_dating_access(auth.uid())
  order by matched_at desc;
';

grant execute on function public.get_dating_matches() to authenticated;

-- 9. Photo bucket (public read, owner-only write inside own folder)
insert into storage.buckets (id, name, public)
values ('dating-photos', 'dating-photos', true)
on conflict (id) do nothing;

drop policy if exists "Public read dating photos" on storage.objects;
create policy "Public read dating photos"
  on storage.objects for select
  using (bucket_id = 'dating-photos');

drop policy if exists "Upload own dating photos" on storage.objects;
create policy "Upload own dating photos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'dating-photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Delete own dating photos" on storage.objects;
create policy "Delete own dating photos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'dating-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- 10. Explicit grants (required on this Supabase project alongside RLS)
grant usage on schema public to anon, authenticated, service_role;
grant all on public.dating_access to service_role;
grant all on public.dating_payments to service_role;
grant select on public.dating_access to authenticated;
grant select on public.dating_payments to authenticated;
grant select, insert, update, delete on public.dating_profiles to authenticated;
grant select, insert, delete on public.dating_likes to authenticated;
grant insert on public.dating_reports to authenticated;
