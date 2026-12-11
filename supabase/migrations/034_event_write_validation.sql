-- Enforce valid event timestamps at the database boundary and prevent
-- organisers from editing denormalised attendance counters.
revoke insert on public.events from anon, authenticated;
grant insert (
  slug, organiser_id, organiser_name, title, category, starts_at, ends_at,
  date_label, venue, campus_location, entry_fee, flyer_url, description,
  directions, registration_instructions, registration_url, media_urls, status
) on public.events to authenticated;

grant update (
  title, category, starts_at, ends_at, date_label, venue, campus_location,
  entry_fee, flyer_url, description, directions, registration_instructions,
  registration_url, media_urls, status
) on public.events to authenticated;

create or replace function public.validate_event_write()
returns trigger
language plpgsql
set search_path = public
as $fn$
begin
  if new.status = 'published' then
    if new.starts_at is null or new.starts_at <= now() then
      raise exception 'Published events must have a future start date and time.';
    end if;
    if new.ends_at is not null and new.ends_at <= new.starts_at then
      raise exception 'Event end date and time must be after the start.';
    end if;
    if nullif(trim(new.title), '') is null
      or nullif(trim(new.category), '') is null
      or nullif(trim(new.description), '') is null
      or nullif(trim(new.venue), '') is null
      or nullif(trim(new.campus_location), '') is null then
      raise exception 'Published events require a title, category, description, venue, and location.';
    end if;
    if new.registration_url is not null and new.registration_url !~ '^https?://' then
      raise exception 'Registration links must use HTTP or HTTPS.';
    end if;
  end if;
  return new;
end;
$fn$;

drop trigger if exists trg_validate_event_write on public.events;
create trigger trg_validate_event_write
  before insert or update of title, category, starts_at, ends_at, description,
    venue, campus_location, registration_url, status
  on public.events
  for each row execute function public.validate_event_write();
