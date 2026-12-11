-- Protect RSVP identities while preserving public aggregate attendance counts.
drop policy if exists "Public read event rsvp counts" on public.event_rsvps;
create policy "Read own or organised event RSVPs"
  on public.event_rsvps for select to authenticated
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.events e
      where e.slug = event_rsvps.event_slug
        and e.organiser_id = auth.uid()
    )
  );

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
  join public.events e on e.slug = r.event_slug
  where r.event_slug = p_event_slug
    and e.status = ''published'';
';

grant execute on function public.get_event_rsvp_counts(text) to anon, authenticated;

drop policy if exists "Users create own event rsvps" on public.event_rsvps;
create policy "Users RSVP to upcoming published events"
  on public.event_rsvps for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.events e
      where e.slug = event_rsvps.event_slug
        and e.status = 'published'
        and e.starts_at > now()
    )
  );

drop policy if exists "Users update own event rsvps" on public.event_rsvps;
create policy "Users update own RSVP to upcoming published events"
  on public.event_rsvps for update to authenticated
  using (
    auth.uid() = user_id
    and exists (
      select 1 from public.events e
      where e.slug = event_rsvps.event_slug
        and e.status = 'published'
        and e.starts_at > now()
    )
  )
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.events e
      where e.slug = event_rsvps.event_slug
        and e.status = 'published'
        and e.starts_at > now()
    )
  );
