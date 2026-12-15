-- ============================================================================
-- MOUAU Connect — Enable Authenticated Business Publishing & Custom Types
-- Safe, idempotent, non-destructive forward migration.
-- ============================================================================

-- Allow custom/Other business types when publishing
alter table public.businesses
  drop constraint if exists businesses_business_type_check;

-- Ensure authenticated users can publish, edit, and remove their own businesses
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

grant select on public.businesses to anon, authenticated;
grant insert, update, delete on public.businesses to authenticated;
