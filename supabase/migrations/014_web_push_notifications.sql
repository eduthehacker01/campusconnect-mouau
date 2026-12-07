-- Per-device Web Push subscriptions and asynchronous notification delivery.
create extension if not exists pg_net;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  expiration_time timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_id_idx
  on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "Users manage own push subscriptions" on public.push_subscriptions;
create policy "Users manage own push subscriptions"
  on public.push_subscriptions for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update, delete on public.push_subscriptions to authenticated;

create or replace function public.dispatch_web_push_for_notification()
returns trigger
language plpgsql
security definer
set search_path = public, net, vault
as $fn$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url
    from vault.decrypted_secrets
    where name = 'mouau_push_function_url'
    limit 1;
  select decrypted_secret into v_secret
    from vault.decrypted_secrets
    where name = 'mouau_push_webhook_secret'
    limit 1;

  if coalesce(v_url, '') = '' or coalesce(v_secret, '') = '' then
    return new;
  end if;

  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_secret
    ),
    body := jsonb_build_object(
      'notification_id', new.id,
      'user_id', new.user_id
    )
  );
  return new;
exception when others then
  -- In-app notification creation must keep working if push delivery is unavailable.
  raise warning 'Web Push dispatch failed for notification %: %', new.id, sqlerrm;
  return new;
end;
$fn$;

drop trigger if exists trg_dispatch_web_push on public.notifications;
create trigger trg_dispatch_web_push
  after insert on public.notifications
  for each row execute function public.dispatch_web_push_for_notification();
