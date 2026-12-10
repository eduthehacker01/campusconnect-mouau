-- Add optional video_url column to marketplace_listings for seller product showcase videos.
-- Safe and idempotent: can be pasted and run directly in the Supabase SQL Editor.

alter table public.marketplace_listings
  add column if not exists video_url text;

-- Ensure public marketplace storage bucket exists
insert into storage.buckets (id, name, public)
values ('marketplace', 'marketplace', true)
on conflict (id) do nothing;
