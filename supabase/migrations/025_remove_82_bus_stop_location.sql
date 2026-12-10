-- Replace legacy '82 Bus Stop' / '82 Bus Stop & Ndoro' location labels across database tables.
-- Safe and idempotent: can be re-run in the Supabase SQL Editor without errors.

update public.marketplace_listings
set campus_location = 'Ndoro, Umudike'
where campus_location ilike '%82 Bus Stop%';

update public.jobs
set campus_location = 'Ndoro, Umudike'
where campus_location ilike '%82 Bus Stop%';

update public.events
set campus_location = 'Ndoro, Umudike'
where campus_location ilike '%82 Bus Stop%';

update public.public_profiles
set campus_location = 'Ndoro, Umudike'
where campus_location ilike '%82 Bus Stop%';

update public.profiles
set campus_location = 'Ndoro, Umudike'
where campus_location ilike '%82 Bus Stop%';

update public.services
set campus_location = 'Ndoro, Umudike'
where campus_location ilike '%82 Bus Stop%';

update public.accommodations
set campus_location = 'Ndoro, Umudike',
    area = case when area ilike '%82 Bus Stop%' then 'Ndoro Junction' else area end
where campus_location ilike '%82 Bus Stop%' or area ilike '%82 Bus Stop%';

update public.lost_and_found_items
set campus_location = 'Ndoro, Umudike'
where campus_location ilike '%82 Bus Stop%';

update public.businesses
set campus_location = 'Ndoro, Umudike',
    address = replace(replace(address, '82 Bus Stop Junction', 'Ndoro Junction'), '82 Bus Stop', 'Ndoro')
where campus_location ilike '%82 Bus Stop%' or address ilike '%82 Bus Stop%';

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'dating_profiles' and column_name = 'location'
  ) then
    execute 'update public.dating_profiles set location = ''Ndoro, Umudike'' where location ilike ''%82 Bus Stop%''';
  end if;
end $$;
