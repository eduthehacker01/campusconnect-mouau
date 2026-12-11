-- Add optional event end time, directions, and registration guidance.
alter table public.events
  add column if not exists ends_at timestamptz,
  add column if not exists directions text,
  add column if not exists registration_instructions text,
  add column if not exists registration_url text;

do $migration$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'events_end_after_start_check'
      and conrelid = 'public.events'::regclass
  ) then
    alter table public.events
      add constraint events_end_after_start_check
      check (ends_at is null or ends_at >= starts_at) not valid;
  end if;
end;
$migration$;

-- Apply the constraint to existing data only after confirming that all stored
-- non-null end times are valid. The NOT VALID check still protects new writes.
