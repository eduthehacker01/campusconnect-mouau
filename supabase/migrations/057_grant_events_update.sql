-- Ensure authenticated organisers have UPDATE permission alongside INSERT/DELETE on public.events
-- and ensure 041 optional event detail columns exist.
alter table public.events
  add column if not exists ends_at timestamptz,
  add column if not exists directions text,
  add column if not exists registration_instructions text,
  add column if not exists registration_url text;

grant select, insert, update, delete on public.events to authenticated;
