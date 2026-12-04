-- ============================================================================
-- MOUAU Connect — Phase 2: User Verification Foundation & Account Deletion Workflow
-- Forward migration (non-destructive, does not touch migrations 001-010).
-- ============================================================================

-- 1. User Verification Requests (Manual Review Required — No Auto-Approval)
create table if not exists public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (
    category in (
      'MOUAU Student',
      'MOUAU Graduate/Alumni',
      'Business Owner',
      'Service Provider',
      'General Community Member'
    )
  ),
  supporting_info text not null check (char_length(trim(supporting_info)) >= 10),
  document_url text,
  status text not null default 'pending' check (
    status in ('pending', 'under_review', 'approved', 'rejected')
  ),
  reviewer_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists verification_requests_user_created_idx
  on public.verification_requests (user_id, created_at desc);

drop trigger if exists trg_verification_requests_updated_at on public.verification_requests;
create trigger trg_verification_requests_updated_at
  before update on public.verification_requests
  for each row execute function public.set_updated_at();

alter table public.verification_requests enable row level security;

drop policy if exists "Users can view own verification requests" on public.verification_requests;
create policy "Users can view own verification requests"
  on public.verification_requests for select to authenticated
  using (auth.uid() = user_id);

-- Strict INSERT policy: users can ONLY submit a pending request (cannot self-approve)
drop policy if exists "Users can submit pending verification requests" on public.verification_requests;
create policy "Users can submit pending verification requests"
  on public.verification_requests for insert to authenticated
  with check (
    auth.uid() = user_id
    and status = 'pending'
    and reviewer_notes is null
  );

-- 2. Secure Account Deletion Requests Workflow
create table if not exists public.account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reason text,
  status text not null default 'pending' check (
    status in ('pending', 'cancelled', 'processed')
  ),
  requested_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists account_deletion_requests_user_idx
  on public.account_deletion_requests (user_id, requested_at desc);

drop trigger if exists trg_account_deletion_requests_updated_at on public.account_deletion_requests;
create trigger trg_account_deletion_requests_updated_at
  before update on public.account_deletion_requests
  for each row execute function public.set_updated_at();

alter table public.account_deletion_requests enable row level security;

drop policy if exists "Users can view own deletion requests" on public.account_deletion_requests;
create policy "Users can view own deletion requests"
  on public.account_deletion_requests for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can create own deletion request" on public.account_deletion_requests;
create policy "Users can create own deletion request"
  on public.account_deletion_requests for insert to authenticated
  with check (
    auth.uid() = user_id
    and status = 'pending'
  );

drop policy if exists "Users can cancel own pending deletion request" on public.account_deletion_requests;
create policy "Users can cancel own pending deletion request"
  on public.account_deletion_requests for update to authenticated
  using (auth.uid() = user_id and status = 'pending')
  with check (auth.uid() = user_id and status = 'cancelled');
