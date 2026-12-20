-- ============================================================================
-- MOUAU Connect — Multi-Image & Short-Video Support for Blogs and Businesses
-- Up to 10 media items total (max 2 short videos) per article or business.
-- Self-contained, safe, idempotent, non-destructive forward migration.
-- ============================================================================

alter table if exists public.blog_articles
  add column if not exists media_urls jsonb default '[]'::jsonb;

alter table if exists public.businesses
  add column if not exists media_urls jsonb default '[]'::jsonb;

insert into storage.buckets (id, name, public)
values ('blog-images', 'blog-images', true)
on conflict (id) do update set public = true;

insert into storage.buckets (id, name, public)
values ('business-images', 'business-images', true)
on conflict (id) do update set public = true;
