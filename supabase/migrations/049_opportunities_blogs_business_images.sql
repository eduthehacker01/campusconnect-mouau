-- ============================================================================
-- MOUAU Connect — Opportunities Publishing, Blog Publishing & Business Images
-- Self-contained, safe, idempotent, non-destructive forward migration.
-- ============================================================================

-- 1. Businesses: add optional cover/restaurant photo support
alter table if exists public.businesses
  add column if not exists image_url text;

insert into storage.buckets (id, name, public)
values ('business-images', 'business-images', true)
on conflict (id) do update set public = true;

drop policy if exists "Public read business images" on storage.objects;
create policy "Public read business images"
  on storage.objects for select
  using (bucket_id = 'business-images');

drop policy if exists "Owners upload own business images" on storage.objects;
create policy "Owners upload own business images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'business-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Owners delete own business images" on storage.objects;
create policy "Owners delete own business images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'business-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- 2. Opportunities: create if missing, allow Training Programme & custom types, enable authenticated publishing
create table if not exists public.opportunities (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  poster_id uuid references auth.users(id) on delete set null,
  poster_name text,
  title text not null,
  opportunity_type text not null,
  source_name text not null,
  eligibility text not null,
  benefit_text text not null,
  deadline text not null,
  official_url text not null default '',
  description text not null,
  status text not null default 'published' check (status in ('draft', 'published', 'expired', 'closed')),
  created_at timestamptz default now()
);

alter table public.opportunities
  add column if not exists poster_id uuid references auth.users(id) on delete set null;

alter table public.opportunities
  add column if not exists poster_name text;

alter table public.opportunities
  drop constraint if exists opportunities_opportunity_type_check;

alter table public.opportunities
  drop constraint if exists opportunities_status_check;

alter table public.opportunities
  add constraint opportunities_status_check check (status in ('draft', 'published', 'expired', 'closed'));

alter table public.opportunities enable row level security;

drop policy if exists "Public read published opportunities" on public.opportunities;
create policy "Public read published opportunities"
  on public.opportunities for select
  using (status in ('published', 'expired', 'closed'));

drop policy if exists "Users read own opportunities" on public.opportunities;
create policy "Users read own opportunities"
  on public.opportunities for select to authenticated
  using (auth.uid() = poster_id);

drop policy if exists "Users create own opportunities" on public.opportunities;
create policy "Users create own opportunities"
  on public.opportunities for insert to authenticated
  with check (auth.uid() = poster_id);

drop policy if exists "Users update own opportunities" on public.opportunities;
create policy "Users update own opportunities"
  on public.opportunities for update to authenticated
  using (auth.uid() = poster_id)
  with check (auth.uid() = poster_id);

drop policy if exists "Users delete own opportunities" on public.opportunities;
create policy "Users delete own opportunities"
  on public.opportunities for delete to authenticated
  using (auth.uid() = poster_id);

grant select on public.opportunities to anon, authenticated;
grant insert, update, delete on public.opportunities to authenticated;
grant all on public.opportunities to service_role;

-- 3. Blog Articles: create if missing, add optional cover image, enable authenticated publishing
create table if not exists public.blog_articles (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  author_id uuid references auth.users(id) on delete set null,
  author_username text not null,
  author_name text not null,
  author_badge text default 'Campus Writer',
  is_popular boolean default false,
  title text not null,
  category text not null,
  excerpt text not null,
  content text not null,
  cover_image_url text,
  read_time_mins integer default 4,
  read_count integer default 0,
  status text not null default 'published' check (status in ('draft', 'published', 'archived')),
  published_at timestamptz default now()
);

alter table public.blog_articles
  add column if not exists cover_image_url text;

alter table public.blog_articles enable row level security;

drop policy if exists "Public read published blog articles" on public.blog_articles;
create policy "Public read published blog articles"
  on public.blog_articles for select
  using (status = 'published');

drop policy if exists "Authors read own blog articles" on public.blog_articles;
create policy "Authors read own blog articles"
  on public.blog_articles for select to authenticated
  using (auth.uid() = author_id);

drop policy if exists "Authors create own blog articles" on public.blog_articles;
create policy "Authors create own blog articles"
  on public.blog_articles for insert to authenticated
  with check (auth.uid() = author_id);

drop policy if exists "Authors update own blog articles" on public.blog_articles;
create policy "Authors update own blog articles"
  on public.blog_articles for update to authenticated
  using (auth.uid() = author_id)
  with check (auth.uid() = author_id);

drop policy if exists "Authors delete own blog articles" on public.blog_articles;
create policy "Authors delete own blog articles"
  on public.blog_articles for delete to authenticated
  using (auth.uid() = author_id);

grant select on public.blog_articles to anon, authenticated;
grant insert, update, delete on public.blog_articles to authenticated;
grant all on public.blog_articles to service_role;

insert into storage.buckets (id, name, public)
values ('blog-images', 'blog-images', true)
on conflict (id) do update set public = true;

drop policy if exists "Public read blog images" on storage.objects;
create policy "Public read blog images"
  on storage.objects for select
  using (bucket_id = 'blog-images');

drop policy if exists "Authors upload own blog images" on storage.objects;
create policy "Authors upload own blog images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'blog-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Authors delete own blog images" on storage.objects;
create policy "Authors delete own blog images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'blog-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
