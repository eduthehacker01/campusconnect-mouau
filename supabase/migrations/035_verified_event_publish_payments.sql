-- One verified payment grants one event publication. Event edits do not
-- consume another pass. The existing free promotion remains in force through
-- 2027-01-09 00:00 UTC, matching the app's publishing plan constant.
alter table public.listing_passes
  add column if not exists used_at timestamptz;

drop policy if exists "Insert own listing passes" on public.listing_passes;
revoke insert, update, delete on public.listing_passes from anon, authenticated;
grant select on public.listing_passes to authenticated;

create unique index if not exists listing_passes_event_reference_unique
  on public.listing_passes (reference)
  where listing_type = 'event';

create or replace function public.has_event_publish_pass(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as '
  select exists (
    select 1 from public.listing_passes
    where user_id = uid and listing_type = ''event'' and used_at is null
  );
';

grant execute on function public.has_event_publish_pass(uuid) to authenticated;

drop policy if exists "Organisers manage own events" on public.events;
create policy "Organisers publish with promo or verified pass"
  on public.events for insert to authenticated
  with check (
    auth.uid() = organiser_id
    and (
      now() < '2027-01-09T00:00:00Z'::timestamptz
      or public.has_event_publish_pass(auth.uid())
    )
  );

create or replace function public.consume_event_publish_pass()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_pass_id uuid;
begin
  if new.status <> 'published'
    or (tg_op = 'UPDATE' and old.status = 'published')
    or now() < '2027-01-09T00:00:00Z'::timestamptz then
    return new;
  end if;

  select id into v_pass_id
  from public.listing_passes
  where user_id = new.organiser_id
    and listing_type = 'event'
    and used_at is null
  order by created_at
  limit 1
  for update skip locked;

  if v_pass_id is null then
    raise exception 'A verified event publishing payment is required.';
  end if;

  update public.listing_passes set used_at = now() where id = v_pass_id;
  return new;
end;
$fn$;

drop trigger if exists trg_consume_event_publish_pass on public.events;
create trigger trg_consume_event_publish_pass
  before insert or update of status on public.events
  for each row execute function public.consume_event_publish_pass();
