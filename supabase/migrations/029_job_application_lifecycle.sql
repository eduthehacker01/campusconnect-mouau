-- ============================================================================
-- MOUAU Connect - Migration 029: Job application lifecycle
-- Standardised statuses, status history, in-app notifications (reuses the
-- existing public.notifications table), email outbox, private CV storage and
-- RPC-only status changes. Idempotent and non-destructive: no jobs or
-- applications are deleted.
-- Statuses: submitted, under_review, shortlisted, selected, not_selected, withdrawn
-- ============================================================================

-- 1. Standardise application statuses (keeps every existing row)
do $$
declare
  c record;
begin
  for c in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname = 'job_applications'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%status%'
  loop
    execute format('alter table public.job_applications drop constraint %I', c.conname);
  end loop;
end $$;

update public.job_applications
set status = case status
  when 'reviewed'  then 'under_review'
  when 'interview' then 'shortlisted'
  when 'hired'     then 'selected'
  when 'rejected'  then 'not_selected'
  else status
end
where status in ('reviewed', 'interview', 'hired', 'rejected');

alter table public.job_applications
  add constraint job_applications_status_check
  check (status in ('submitted', 'under_review', 'shortlisted', 'selected', 'not_selected', 'withdrawn'));

alter table public.job_applications
  add column if not exists cv_path text,
  add column if not exists employer_note text,
  add column if not exists updated_at timestamptz not null default now();

-- legacy public CV URLs -> storage path (so they can be served by signed URL)
update public.job_applications
set cv_path = substring(cv_url from '/job-resumes/(.*)$')
where cv_path is null and cv_url ilike '%/job-resumes/%';

-- 2. Notifications: reuse existing table, add metadata only
alter table public.notifications
  add column if not exists metadata jsonb not null default '{}'::jsonb;

-- 3. Status history
create table if not exists public.job_application_events (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.job_applications(id) on delete cascade,
  job_slug text not null,
  from_status text,
  to_status text not null,
  changed_by uuid references auth.users(id) on delete set null,
  actor_role text not null default 'employer' check (actor_role in ('applicant', 'employer', 'system')),
  message text,
  created_at timestamptz not null default now()
);

create index if not exists job_application_events_app_idx
  on public.job_application_events (application_id, created_at);

alter table public.job_application_events enable row level security;

drop policy if exists "Applicants and employers read application events" on public.job_application_events;
create policy "Applicants and employers read application events"
  on public.job_application_events for select to authenticated
  using (
    exists (
      select 1 from public.job_applications a
      where a.id = job_application_events.application_id
        and (
          a.user_id = auth.uid()
          or exists (
            select 1 from public.jobs j
            where j.slug = a.job_slug and j.employer_id = auth.uid()
          )
        )
    )
  );

grant select on public.job_application_events to authenticated;

-- backfill only the factual "submitted" event for existing applications
insert into public.job_application_events
  (application_id, job_slug, from_status, to_status, changed_by, actor_role, created_at)
select a.id, a.job_slug, null, 'submitted', a.user_id, 'applicant', a.created_at
from public.job_applications a
where not exists (
  select 1 from public.job_application_events e where e.application_id = a.id
);

-- 4. Email outbox (server-side only; no direct client access)
create table if not exists public.job_application_emails (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null unique references public.job_application_events(id) on delete cascade,
  application_id uuid not null references public.job_applications(id) on delete cascade,
  recipient text not null,
  subject text,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  provider_message_id text,
  error text,
  attempts int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.job_application_emails enable row level security;
-- intentionally no policies: only the SECURITY DEFINER functions below touch it.
revoke all on public.job_application_emails from anon, authenticated;

-- 5. Lock down direct writes to job_applications
drop policy if exists "Users update own job applications" on public.job_applications;
drop policy if exists "Employers update status for own job applications" on public.job_applications;
drop policy if exists "Users withdraw own job applications" on public.job_applications;
revoke update, delete on public.job_applications from authenticated, anon;

drop policy if exists "Users submit own job applications" on public.job_applications;
create policy "Users submit own job applications"
  on public.job_applications for insert to authenticated
  with check (
    auth.uid() = user_id
    and status = 'submitted'
    and exists (
      select 1 from public.jobs j
      where j.slug = job_applications.job_slug and j.status = 'published'
    )
  );

-- 6. Helper: notification wording
create or replace function public.job_status_text(p_status text, p_job_title text)
returns text
language sql
immutable
as $$
  select case p_status
    when 'submitted'    then 'Your application for ' || p_job_title || ' has been received.'
    when 'under_review' then 'Your application for ' || p_job_title || ' is now under review.'
    when 'shortlisted'  then 'Good news! You''ve been shortlisted for ' || p_job_title || '.'
    when 'selected'     then 'Congratulations! You''ve been selected for ' || p_job_title || '.'
    when 'not_selected' then 'Your application for ' || p_job_title || ' has been updated. Unfortunately, you were not selected.'
    when 'withdrawn'    then 'Your application for ' || p_job_title || ' was withdrawn.'
    else 'Your application for ' || p_job_title || ' was updated.'
  end
$$;

-- 7. Trigger: new application -> history event + notifications
create or replace function public.on_job_application_created()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_job record;
  v_event uuid;
begin
  insert into public.job_application_events
    (application_id, job_slug, from_status, to_status, changed_by, actor_role)
  values (new.id, new.job_slug, null, 'submitted', new.user_id, 'applicant')
  returning id into v_event;

  select id, employer_id, title, employer_name into v_job
  from public.jobs where slug = new.job_slug;

  insert into public.notifications (user_id, type, title, body, href, metadata)
  values (
    new.user_id,
    'job_application_status',
    'Application received',
    public.job_status_text('submitted', new.job_title),
    '/dashboard/applications?app=' || new.id,
    jsonb_build_object(
      'application_id', new.id, 'job_id', v_job.id, 'job_slug', new.job_slug,
      'employer_name', coalesce(v_job.employer_name, new.employer_name),
      'status', 'submitted', 'event_id', v_event
    )
  );

  if v_job.employer_id is not null and v_job.employer_id <> new.user_id then
    insert into public.notifications (user_id, type, title, body, href, metadata)
    values (
      v_job.employer_id,
      'job_application',
      coalesce(nullif(new.applicant_name, ''), 'A candidate') || ' applied for ' || new.job_title,
      'Open My Job Posts to review their profile, CV and cover note.',
      '/dashboard/jobs',
      jsonb_build_object(
        'application_id', new.id, 'job_id', v_job.id, 'job_slug', new.job_slug
      )
    );
  end if;

  return new;
end;
$fn$;

drop trigger if exists trg_job_application_created on public.job_applications;
create trigger trg_job_application_created
  after insert on public.job_applications
  for each row execute function public.on_job_application_created();

-- 8. RPC: employer changes status and/or sends a message
create or replace function public.update_job_application_status(
  p_application_id uuid,
  p_status text,
  p_message text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_uid uuid := auth.uid();
  v_app public.job_applications%rowtype;
  v_job record;
  v_msg text := nullif(left(btrim(coalesce(p_message, '')), 1000), '');
  v_changed boolean;
  v_last_msg text;
  v_event uuid;
  v_title text;
  v_body text;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  if p_status not in ('submitted', 'under_review', 'shortlisted', 'selected', 'not_selected') then
    raise exception 'Invalid application status' using errcode = '22023';
  end if;

  select * into v_app from public.job_applications where id = p_application_id for update;
  if not found then
    raise exception 'Application not found' using errcode = 'P0002';
  end if;

  select id, employer_id, employer_name, title into v_job
  from public.jobs where slug = v_app.job_slug;

  if v_job.employer_id is null or v_job.employer_id <> v_uid then
    raise exception 'Not authorised to manage this application' using errcode = '42501';
  end if;

  if v_app.status = 'withdrawn' then
    raise exception 'This application was withdrawn by the applicant' using errcode = '22023';
  end if;

  v_changed := p_status <> v_app.status;

  if not v_changed then
    if v_msg is null then
      return jsonb_build_object('changed', false, 'event_id', null, 'status', v_app.status);
    end if;
    select message into v_last_msg
    from public.job_application_events
    where application_id = v_app.id
    order by created_at desc limit 1;
    if v_last_msg is not distinct from v_msg then
      return jsonb_build_object('changed', false, 'event_id', null, 'status', v_app.status, 'duplicate', true);
    end if;
  end if;

  update public.job_applications
  set status = p_status,
      employer_note = coalesce(v_msg, case when v_changed then null else employer_note end),
      updated_at = now()
  where id = v_app.id;

  insert into public.job_application_events
    (application_id, job_slug, from_status, to_status, changed_by, actor_role, message)
  values (v_app.id, v_app.job_slug, v_app.status, p_status, v_uid, 'employer', v_msg)
  returning id into v_event;

  if v_changed then
    v_title := case p_status
      when 'submitted'    then 'Application received'
      when 'under_review' then 'Application under review'
      when 'shortlisted'  then 'You''ve been shortlisted'
      when 'selected'     then 'You''ve been selected'
      else 'Application update'
    end;
    v_body := public.job_status_text(p_status, v_app.job_title);
  else
    v_title := 'New message about ' || v_app.job_title;
    v_body := 'Your application for ' || v_app.job_title || ' has a new message from the employer.';
  end if;

  if v_msg is not null then
    v_body := v_body || E'\n\n"' || v_msg || '"';
  end if;

  insert into public.notifications (user_id, type, title, body, href, metadata)
  values (
    v_app.user_id,
    'job_application_status',
    v_title,
    v_body,
    '/dashboard/applications?app=' || v_app.id,
    jsonb_build_object(
      'application_id', v_app.id, 'job_id', v_job.id, 'job_slug', v_app.job_slug,
      'employer_name', coalesce(v_job.employer_name, v_app.employer_name),
      'status', p_status, 'event_id', v_event, 'has_message', v_msg is not null
    )
  );

  return jsonb_build_object(
    'changed', v_changed, 'event_id', v_event, 'status', p_status,
    'application_id', v_app.id
  );
end;
$fn$;

-- 9. RPC: applicant withdraws (history is kept)
create or replace function public.withdraw_job_application(p_application_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_uid uuid := auth.uid();
  v_app public.job_applications%rowtype;
  v_job record;
  v_event uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  select * into v_app from public.job_applications
  where id = p_application_id and user_id = v_uid for update;
  if not found then
    raise exception 'Application not found' using errcode = 'P0002';
  end if;

  if v_app.status = 'withdrawn' then
    return jsonb_build_object('changed', false, 'status', 'withdrawn');
  end if;

  update public.job_applications
  set status = 'withdrawn', updated_at = now()
  where id = v_app.id;

  insert into public.job_application_events
    (application_id, job_slug, from_status, to_status, changed_by, actor_role)
  values (v_app.id, v_app.job_slug, v_app.status, 'withdrawn', v_uid, 'applicant')
  returning id into v_event;

  select id, employer_id into v_job from public.jobs where slug = v_app.job_slug;
  if v_job.employer_id is not null and v_job.employer_id <> v_uid then
    insert into public.notifications (user_id, type, title, body, href, metadata)
    values (
      v_job.employer_id, 'job_application',
      coalesce(nullif(v_app.applicant_name, ''), 'A candidate') || ' withdrew their application',
      'Application for ' || v_app.job_title || ' was withdrawn.',
      '/dashboard/jobs',
      jsonb_build_object('application_id', v_app.id, 'job_id', v_job.id, 'job_slug', v_app.job_slug)
    );
  end if;

  return jsonb_build_object('changed', true, 'status', 'withdrawn', 'event_id', v_event);
end;
$fn$;

-- 10. RPC: claim / finish an email send (deduplicated per history event)
create or replace function public.claim_job_email(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_uid uuid := auth.uid();
  v_ev public.job_application_events%rowtype;
  v_app public.job_applications%rowtype;
  v_job record;
  v_allowed boolean := false;
  v_claimed uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  select * into v_ev from public.job_application_events where id = p_event_id;
  if not found then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;

  select * into v_app from public.job_applications where id = v_ev.application_id;
  select employer_id, employer_name, title into v_job from public.jobs where slug = v_app.job_slug;

  if v_ev.actor_role = 'employer' and v_job.employer_id = v_uid then
    v_allowed := true;
  elsif v_ev.actor_role = 'applicant' and v_ev.to_status = 'submitted'
        and v_app.user_id = v_uid and v_ev.changed_by = v_uid then
    v_allowed := true;
  end if;

  if not v_allowed then
    raise exception 'Not authorised' using errcode = '42501';
  end if;

  if v_ev.to_status = 'withdrawn' or coalesce(v_app.applicant_email, '') = '' then
    return jsonb_build_object('send', false, 'reason', 'not_applicable');
  end if;

  insert into public.job_application_emails (event_id, application_id, recipient, status)
  values (v_ev.id, v_app.id, v_app.applicant_email, 'pending')
  on conflict (event_id) do update
    set status = 'pending',
        attempts = public.job_application_emails.attempts + 1,
        updated_at = now()
    where public.job_application_emails.status = 'failed'
      and public.job_application_emails.attempts < 3
  returning id into v_claimed;

  if v_claimed is null then
    return jsonb_build_object('send', false, 'reason', 'duplicate');
  end if;

  return jsonb_build_object(
    'send', true,
    'recipient', v_app.applicant_email,
    'applicant_name', v_app.applicant_name,
    'job_title', v_app.job_title,
    'employer_name', coalesce(v_job.employer_name, v_app.employer_name),
    'status', v_ev.to_status,
    'status_changed', v_ev.from_status is distinct from v_ev.to_status,
    'message', v_ev.message,
    'application_id', v_app.id
  );
end;
$fn$;

create or replace function public.finish_job_email(
  p_event_id uuid,
  p_status text,
  p_subject text default null,
  p_provider_id text default null,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_uid uuid := auth.uid();
  v_row public.job_application_emails%rowtype;
  v_ok boolean;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if p_status not in ('sent', 'failed') then
    raise exception 'Invalid email status' using errcode = '22023';
  end if;

  select * into v_row from public.job_application_emails where event_id = p_event_id;
  if not found then
    raise exception 'Email record not found' using errcode = 'P0002';
  end if;

  select exists (
    select 1
    from public.job_applications a
    left join public.jobs j on j.slug = a.job_slug
    where a.id = v_row.application_id
      and (a.user_id = v_uid or j.employer_id = v_uid)
  ) into v_ok;
  if not v_ok then
    raise exception 'Not authorised' using errcode = '42501';
  end if;

  update public.job_application_emails
  set status = p_status,
      subject = coalesce(p_subject, subject),
      provider_message_id = p_provider_id,
      error = left(p_error, 500),
      updated_at = now()
  where event_id = p_event_id;
end;
$fn$;

revoke all on function public.update_job_application_status(uuid, text, text) from public, anon;
revoke all on function public.withdraw_job_application(uuid) from public, anon;
revoke all on function public.claim_job_email(uuid) from public, anon;
revoke all on function public.finish_job_email(uuid, text, text, text, text) from public, anon;
grant execute on function public.update_job_application_status(uuid, text, text) to authenticated;
grant execute on function public.withdraw_job_application(uuid) to authenticated;
grant execute on function public.claim_job_email(uuid) to authenticated;
grant execute on function public.finish_job_email(uuid, text, text, text, text) to authenticated;

-- 11. Private CV storage
update storage.buckets set public = false where id = 'job-resumes';

drop policy if exists "Public read job resumes" on storage.objects;
drop policy if exists "Authenticated read job resumes" on storage.objects;
drop policy if exists "Applicants read own job resumes" on storage.objects;
drop policy if exists "Employers read applicant resumes" on storage.objects;

create policy "Applicants read own job resumes"
  on storage.objects for select to authenticated
  using (bucket_id = 'job-resumes' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Employers read applicant resumes"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'job-resumes'
    and exists (
      select 1
      from public.job_applications a
      join public.jobs j on j.slug = a.job_slug
      where j.employer_id = auth.uid()
        and a.cv_path = storage.objects.name
    )
  );

-- 12. Realtime (RLS still applies to what each user receives)
do $$
declare
  t text;
begin
  foreach t in array array['job_applications', 'job_application_events', 'notifications']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception
      when duplicate_object then null;
      when undefined_object then null;
    end;
  end loop;
end $$;
