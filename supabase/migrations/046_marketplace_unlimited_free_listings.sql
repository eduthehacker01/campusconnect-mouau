-- Allow unlimited free marketplace listings for all users.
-- Removes the 2-listing free quota / N500 Paystack fee trigger so marketplace is completely free.

drop trigger if exists trg_enforce_marketplace_listing_quota on public.marketplace_listings;
drop function if exists public.enforce_marketplace_listing_quota();
