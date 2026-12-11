-- Allow organisers to retrieve their own cancelled/pending events and notify
-- registered attendees when material event details change.
drop policy if exists "Organisers read own events" on public.events;
create policy "Organisers read own events"
  on public.events for select to authenticated
  using (auth.uid() = organiser_id);

drop policy if exists "Organisers update own events" on public.events;
create policy "Organisers update own events"
  on public.events for update to authenticated
  using (auth.uid() = organiser_id)
  with check (auth.uid() = organiser_id);

create or replace function public.notify_event_attendees_on_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_type text;
  v_title text;
  v_body text;
begin
  if new.status = 'cancelled' and old.status is distinct from new.status then
    v_type := 'event_cancelled';
    v_title := coalesce(new.title, 'An event') || ' was cancelled';
    v_body := 'The organiser cancelled this event.';
  elsif new.status = 'published' and old.status = 'published' and (
    old.title is distinct from new.title
    or old.description is distinct from new.description
    or old.starts_at is distinct from new.starts_at
    or old.venue is distinct from new.venue
    or old.campus_location is distinct from new.campus_location
    or old.entry_fee is distinct from new.entry_fee
  ) then
    v_type := 'event_updated';
    v_title := coalesce(new.title, 'An event') || ' was updated';
    v_body := 'Check the event details for the latest information.';
  else
    return new;
  end if;

  insert into public.notifications (user_id, type, title, body, href)
  select distinct r.user_id, v_type, v_title, v_body, '/events/' || new.slug
  from public.event_rsvps r
  where r.event_slug = new.slug
    and r.user_id <> coalesce(new.organiser_id, '00000000-0000-0000-0000-000000000000'::uuid);
  return new;
end;
$fn$;

drop trigger if exists trg_notify_event_attendees_on_change on public.events;
create trigger trg_notify_event_attendees_on_change
  after update on public.events
  for each row execute function public.notify_event_attendees_on_change();
