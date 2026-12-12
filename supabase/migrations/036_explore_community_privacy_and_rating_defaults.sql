-- Keep public community discovery safe and member counts accurate without
-- exposing community_memberships rows or user IDs to anonymous visitors.

drop policy if exists "Public read communities" on public.communities;
create policy "Public read communities"
  on public.communities for select
  using (is_public = true);

drop policy if exists "Public read memberships" on public.community_memberships;
drop policy if exists "Users read own memberships" on public.community_memberships;
create policy "Users read own memberships"
  on public.community_memberships for select to authenticated
  using (auth.uid() = user_id);

-- Community totals and sample flags are system-managed, not organiser input.
revoke insert, update on public.communities from authenticated;
grant insert (slug, admin_id, admin_name, name, category, campus_location, description, is_public, image_url)
  on public.communities to authenticated;
grant update (name, category, campus_location, description, is_public, image_url)
  on public.communities to authenticated;

drop policy if exists "Authenticated users create communities" on public.communities;
create policy "Authenticated users create communities"
  on public.communities for insert to authenticated
  with check (auth.uid() = admin_id and member_count = 0 and is_sample = false);

drop policy if exists "Admins update own communities" on public.communities;
create policy "Admins update own communities"
  on public.communities for update to authenticated
  using (auth.uid() = admin_id)
  with check (auth.uid() = admin_id);

drop policy if exists "Users join communities" on public.community_memberships;
create policy "Users join communities"
  on public.community_memberships for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.communities c
      where c.slug = community_slug and c.is_public = true
    )
  );

drop policy if exists "Public read community posts" on public.community_posts;
create policy "Public read community posts"
  on public.community_posts for select
  using (
    exists (
      select 1 from public.communities c
      where c.slug = community_posts.community_slug and c.is_public = true
    )
  );

drop policy if exists "Authenticated users create posts" on public.community_posts;
drop policy if exists "Users create posts" on public.community_posts;
create policy "Authenticated users create posts"
  on public.community_posts for insert to authenticated
  with check (
    auth.uid() = author_id
    and exists (
      select 1 from public.communities c
      where c.slug = community_slug and c.is_public = true
    )
  );

drop policy if exists "Public read post comments" on public.community_post_comments;
create policy "Public read post comments"
  on public.community_post_comments for select
  using (
    exists (
      select 1
      from public.community_posts p
      join public.communities c on c.slug = p.community_slug
      where p.id = community_post_comments.post_id and c.is_public = true
    )
  );

drop policy if exists "Users create comments" on public.community_post_comments;
create policy "Users create comments"
  on public.community_post_comments for insert to authenticated
  with check (
    auth.uid() = author_id
    and exists (
      select 1
      from public.community_posts p
      join public.communities c on c.slug = p.community_slug
      where p.id = post_id and c.is_public = true
    )
  );

drop policy if exists "Users like posts" on public.community_post_likes;
create policy "Users like posts"
  on public.community_post_likes for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.community_posts p
      join public.communities c on c.slug = p.community_slug
      where p.id = post_id and c.is_public = true
    )
  );

drop policy if exists "Users like comments" on public.community_comment_likes;
create policy "Users like comments"
  on public.community_comment_likes for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.community_post_comments pc
      join public.community_posts p on p.id = pc.post_id
      join public.communities c on c.slug = p.community_slug
      where pc.id = comment_id and c.is_public = true
    )
  );

drop policy if exists "Public read post likes" on public.community_post_likes;
create policy "Users read own post likes"
  on public.community_post_likes for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Public read comment likes" on public.community_comment_likes;
create policy "Users read own comment likes"
  on public.community_comment_likes for select to authenticated
  using (auth.uid() = user_id);

create or replace function public.sync_community_member_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if tg_op = 'INSERT' then
    update public.communities
       set member_count = coalesce(member_count, 0) + 1
     where slug = new.community_slug;
    return new;
  elsif tg_op = 'DELETE' then
    update public.communities
       set member_count = greatest(0, coalesce(member_count, 0) - 1)
     where slug = old.community_slug;
    return old;
  end if;
  return null;
end;
$fn$;

drop trigger if exists trg_sync_community_member_count on public.community_memberships;
create trigger trg_sync_community_member_count
  after insert or delete on public.community_memberships
  for each row execute function public.sync_community_member_count();

update public.communities c
   set member_count = coalesce(members.count, 0)
  from (
    select cm.community_slug, count(*)::integer as count
      from public.community_memberships cm
     group by cm.community_slug
  ) members
 where members.community_slug = c.slug;

update public.communities c
   set member_count = 0
 where not exists (
   select 1 from public.community_memberships cm where cm.community_slug = c.slug
 );

-- Ratings are displayed only when genuine review counts exist. Remove the
-- fabricated 4.8 default from future service/business rows without rewriting
-- any existing record values.
alter table public.services alter column rating_avg drop default;
alter table public.businesses alter column rating_avg drop default;

-- Expose explicit opportunity lifecycle states and the supported training
-- category without changing any existing opportunity rows.
alter table public.opportunities
  drop constraint if exists opportunities_opportunity_type_check;
alter table public.opportunities
  add constraint opportunities_opportunity_type_check
  check (opportunity_type in (
    'Scholarship', 'Internship', 'SIWES', 'Grant', 'Fellowship',
    'Competition', 'Tech Bootcamp', 'Training Programme'
  )) not valid;

alter table public.opportunities
  drop constraint if exists opportunities_status_check;
alter table public.opportunities
  add constraint opportunities_status_check
  check (status in ('draft', 'published', 'expired', 'closed')) not valid;

-- Prevent new Lost & Found listings from publishing contact details or
-- sensitive identifiers. Existing rows are not rewritten; unsafe old rows
-- are hidden by the public query until their owners can correct them.
create or replace function public.reject_sensitive_lost_found_details()
returns trigger
language plpgsql
set search_path = public
as $fn$
declare
  v_text text;
begin
  v_text := concat_ws(' ', new.title, new.area_detail, new.description, new.contact_instructions);
  if v_text ~* '[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}'
     or v_text ~* '\m[0-9]{8,}\M'
     or v_text ~* '(\+?234|0)[[:space:]().-]*([0-9][[:space:]().-]*){9,10}'
     or v_text ~* '(password|passcode|security code|\bpin\b)[[:space:]]*[:= -]?[[:alnum:]]{4,}'
     or v_text ~* '(matric|student id|card number|account number|\bbvn\b|\bNIN\b|passport)[[:space:]]*(no\.?|number|#|:)?[[:space:]]*[:#-]?[[:alnum:]/-]{6,}' then
    raise exception 'Remove private contact information and sensitive identifiers from this public listing.';
  end if;
  return new;
end;
$fn$;

drop trigger if exists trg_reject_sensitive_lost_found_details on public.lost_and_found_items;
create trigger trg_reject_sensitive_lost_found_details
  before insert or update of title, area_detail, description, contact_instructions on public.lost_and_found_items
  for each row execute function public.reject_sensitive_lost_found_details();

drop policy if exists "Public read published lost and found" on public.lost_and_found_items;
create policy "Public read active and resolved lost and found"
  on public.lost_and_found_items for select
  using (status in ('published', 'resolved'));

grant update (item_status, title, campus_location, area_detail, description, contact_instructions, status)
  on public.lost_and_found_items to authenticated;
drop policy if exists "Reporters update own lost and found" on public.lost_and_found_items;
create policy "Reporters update own lost and found"
  on public.lost_and_found_items for update to authenticated
  using (auth.uid() = reporter_id)
  with check (auth.uid() = reporter_id);
