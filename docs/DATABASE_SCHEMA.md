# Database Schema Reference — MOUAU Connect

All SQL migrations reside in `supabase/migrations/` and are applied strictly in forward numerical order without rewriting existing history:

1. `001_milestone1_public_schema.sql` — Public catalog tables & initial `public_profiles` view.
2. `002_milestone1_rls_policies.sql` — Public read-only RLS policies.
3. `003_seed_public_content.sql` — Initial public sample seed records.
4. `004_remove_absu_scope.sql` — Forward cleanup focusing seed data exclusively on MOUAU & Umudike.
5. `005_phase2_auth_and_profiles.sql` — Extended `public.profiles`, `public.account_activities`, `public.public_profiles` privacy-aware view, `is_username_available()` RPC, `handle_new_user()` trigger, strict RLS, and `avatars`/`covers` storage buckets.
6. `006_phase3_social_and_communities.sql` — Social & community tables.
7. `007_phase4_marketplace_commerce.sql` — Marketplace commerce & saved items.
8. `008_phase5_jobs_and_events.sql` — Job applications & event RSVPs.
9. `009_phase5_job_posting.sql` — Job posting workflow.
10. `010_phase6_publishing_and_notifications.sql` — Publishing & notifications.
11. `011_phase2_verification_and_deletion.sql` — **Phase 2 addition:** `public.verification_requests` (5 categories, strict `status = 'pending'` insert RLS preventing self-approval) and `public.account_deletion_requests` (owner-only pending/cancel workflow).
12. *(Prefix `012` reserved for `origin/phase-1-public-qa` moderation cleanup migration.)*
13. `013_allow_guest_reports.sql` — **Phase 1 guest reporting addition** (renamed from `005_allow_guest_reports.sql` to eliminate duplicate `005_` prefix): adds `target_title`, `is_guest_report`, and constrained `anon` `INSERT` RLS policy on `public.reports`.
