-- Cancelled events remain publicly viewable with their cancelled status.
drop policy if exists "Public read published events" on public.events;
create policy "Public read available event details"
  on public.events for select to anon, authenticated
  using (status in ('published', 'cancelled'));

drop policy if exists "Organisers read own events" on public.events;
create policy "Organisers read own events"
  on public.events for select to authenticated
  using (auth.uid() = organiser_id);

create or replace function public.get_event_rsvp_counts(p_event_slug text)
returns table (going_count bigint, interested_count bigint)
language sql
stable
security definer
set search_path = public
as '
  select
    count(*) filter (where r.status = ''going''),
    count(*) filter (where r.status = ''interested'')
  from public.event_rsvps r
  where r.event_slug = p_event_slug;
';

grant execute on function public.get_event_rsvp_counts(text) to anon, authenticated;
