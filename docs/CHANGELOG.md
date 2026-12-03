# Changelog — Phase 2 (Authentication & User Management)

## Branch `phase-2-auth-user-management` (2026-12-03)
- **Database (`supabase/migrations/011_phase2_verification_and_deletion.sql`):**
  - Added `public.verification_requests` table supporting 5 verification categories (`MOUAU Student`, `MOUAU Graduate/Alumni`, `Business Owner`, `Service Provider`, `General Community Member`) with strict RLS preventing self-approval.
  - Added `public.account_deletion_requests` table with owner-only RLS for submitting and cancelling pending deletion requests.
- **Account Settings (`app/(dashboard)/dashboard/account/page.jsx`):**
  - Added **Update Email Address** workflow via `supabase.auth.updateUser({ email })` with validation and activity logging.
  - Added **Community Verification** request submission and status tracking (manual review only; no auto-awarded badges).
  - Added **Account Deletion Request** workflow with explicit `DELETE` confirmation and ability to cancel pending requests.
- **User Dashboard (`app/(dashboard)/dashboard/page.jsx`):**
  - Added **Saved Items**, **My Listings**, and **Notifications & Activity** summary overview cards plus **Quick Actions** links.
- **Password Recovery (`components/auth/ResetPasswordForm.jsx`):**
  - Improved expired/invalid token handling by surfacing URL `error_description` and `exchangeCodeForSession` failure details cleanly.
- **Documentation (`docs/`):**
  - Added `docs/SECURITY.md`, `docs/IMPLEMENTATION_STATUS.md`, `docs/MASTER_ROADMAP.md`, `docs/DATABASE_SCHEMA.md`, and `docs/CHANGELOG.md`.
