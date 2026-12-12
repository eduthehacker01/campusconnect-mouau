-- ============================================================================
-- MOUAU Connect — Migration 020: Dating Chat Reply, Edit & Delete Support
-- Adds reply tagging (reply_to_*), edit timestamp (edited_at), delete for
-- everyone (is_deleted), and per-user soft delete (deleted_for_sender /
-- deleted_for_recipient), plus sender UPDATE RLS policy on dating_messages.
-- ============================================================================

alter table public.dating_messages
  add column if not exists reply_to_id uuid references public.dating_messages(id) on delete set null,
  add column if not exists reply_to_sender text,
  add column if not exists reply_to_body text,
  add column if not exists edited_at timestamptz,
  add column if not exists is_deleted boolean not null default false,
  add column if not exists deleted_for_sender boolean not null default false,
  add column if not exists deleted_for_recipient boolean not null default false;

create index if not exists dating_messages_reply_to_idx
  on public.dating_messages (reply_to_id)
  where reply_to_id is not null;

drop policy if exists "Senders update own dating messages" on public.dating_messages;
create policy "Senders update own dating messages"
  on public.dating_messages for update to authenticated
  using (auth.uid() = sender_id)
  with check (auth.uid() = sender_id);
