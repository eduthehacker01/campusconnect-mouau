-- Tighten Dating chat access after unmatch, block, or profile deactivation.
-- Existing messages are retained; they become inaccessible to the former pair.

create or replace function public.dating_chat_is_allowed(u1 uuid, u2 uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as '
  select u1 is not null
    and u2 is not null
    and u1 <> u2
    and public.are_dating_matched(u1, u2)
    and exists (
      select 1 from public.dating_profiles a
      join public.dating_profiles b on b.user_id = u2
      where a.user_id = u1 and a.is_visible and b.is_visible
    )
    and not exists (
      select 1 from public.dating_blocks block
      where (block.blocker_id = u1 and block.blocked_id = u2)
         or (block.blocker_id = u2 and block.blocked_id = u1)
    );
';

grant execute on function public.dating_chat_is_allowed(uuid, uuid) to authenticated;

drop policy if exists "Read own dating messages" on public.dating_messages;
create policy "Read messages in active dating matches"
  on public.dating_messages for select to authenticated
  using (
    (auth.uid() = sender_id or auth.uid() = recipient_id)
    and public.dating_chat_is_allowed(sender_id, recipient_id)
  );

drop policy if exists "Send dating message to match" on public.dating_messages;
create policy "Send dating message to active match"
  on public.dating_messages for insert to authenticated
  with check (
    auth.uid() = sender_id
    and public.dating_chat_is_allowed(sender_id, recipient_id)
  );

drop policy if exists "Mark received dating messages read" on public.dating_messages;
create policy "Mark received active match messages read"
  on public.dating_messages for update to authenticated
  using (
    auth.uid() = recipient_id
    and public.dating_chat_is_allowed(sender_id, recipient_id)
  )
  with check (
    auth.uid() = recipient_id
    and public.dating_chat_is_allowed(sender_id, recipient_id)
  );

drop policy if exists "Senders update own dating messages" on public.dating_messages;
create policy "Senders update active match messages"
  on public.dating_messages for update to authenticated
  using (
    auth.uid() = sender_id
    and public.dating_chat_is_allowed(sender_id, recipient_id)
  )
  with check (
    auth.uid() = sender_id
    and public.dating_chat_is_allowed(sender_id, recipient_id)
  );

-- Route dating notifications back into the Dating app instead of business chat.
update public.notifications
set href = '/dating'
where type in ('match', 'dating_message')
  and href like '/dashboard/messages%';
