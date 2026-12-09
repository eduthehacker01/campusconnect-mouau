-- 1. Allow organisers to update their own published events
drop policy if exists "Organisers update own events" on public.events;
create policy "Organisers update own events"
  on public.events for update to authenticated
  using (auth.uid() = organiser_id)
  with check (auth.uid() = organiser_id);

-- 2. Notify event organiser when someone marks Interested or Going
create or replace function public.notify_on_event_rsvp()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_organiser_id uuid;
  v_event_title text;
  v_actor_name text;
  v_verb text;
begin
  select organiser_id, title
    into v_organiser_id, v_event_title
  from public.events
  where slug = new.event_slug
  limit 1;

  if v_organiser_id is null or v_organiser_id = new.user_id then
    return new;
  end if;

  select coalesce(nullif(trim(full_name), ''), '@' || username, 'Someone')
    into v_actor_name
  from public.profiles
  where id = new.user_id
  limit 1;

  v_verb := case when new.status = 'going' then 'is going to' else 'is interested in' end;

  insert into public.notifications (user_id, type, title, body, href)
  values (
    v_organiser_id,
    'event_rsvp',
    coalesce(v_actor_name, 'Someone') || ' ' || v_verb || ' ' || coalesce(v_event_title, new.event_title, 'your event'),
    'Tap to view your event details and attendees.',
    '/events/' || new.event_slug
  );

  return new;
end;
$fn$;

drop trigger if exists trg_notify_event_rsvp on public.event_rsvps;
create trigger trg_notify_event_rsvp
  after insert or update on public.event_rsvps
  for each row execute function public.notify_on_event_rsvp();
