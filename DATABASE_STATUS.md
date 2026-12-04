# MOUAU Connect — Database & Supabase Integration Status

**Last Verified:** 2026-12-02 (Live read-only inspection via `NEXT_PUBLIC_SUPABASE_ANON_KEY`)

---

## Live Supabase Table Audit

| Table / View | Live Status | Notes |
| :--- | :---: | :--- |
| `public.profiles` | **Exists (1 row, HTTP 200)** | Pre-existing table from auth/KYC setup. **Action needed:** Restrict direct `anon` `SELECT` once `public_profiles` view is created so private fields (`email`, `matric_number`, `kyc_image_url`) are never exposed to guests. |
| `public.public_profiles` | **Not Applied (404)** | Defined in `001_milestone1_public_schema.sql` |
| `public.marketplace_listings` | **Not Applied (404)** | Defined in `001_milestone1_public_schema.sql` |
| `public.jobs` | **Not Applied (404)** | Defined in `001_milestone1_public_schema.sql` |
| `public.events` | **Not Applied (404)** | Defined in `001_milestone1_public_schema.sql` |
| `public.communities` | **Not Applied (404)** | Defined in `001_milestone1_public_schema.sql` |
| `public.services` | **Not Applied (404)** | Defined in `001_milestone1_public_schema.sql` |
| `public.accommodations` | **Not Applied (404)** | Defined in `001_milestone1_public_schema.sql` |
| `public.opportunities` | **Not Applied (404)** | Defined in `001_milestone1_public_schema.sql` |
| `public.blog_articles` | **Not Applied (404)** | Defined in `001_milestone1_public_schema.sql` |
| `public.lost_and_found_items` | **Not Applied (404)** | Defined in `001_milestone1_public_schema.sql` |
| `public.businesses` | **Not Applied (404)** | Defined in `001_milestone1_public_schema.sql` |
| `public.business_menu_items` | **Not Applied (404)** | Defined in `001_milestone1_public_schema.sql` |
| `public.reports` | **Not Applied (404)** | Defined in `001_milestone1_public_schema.sql` + `011_allow_guest_reports.sql` |

---

## Current Runtime Behaviour
- All public queries in `lib/data/publicQueries.js` attempt to query Supabase first via `getSupabaseServerClient()` (using only the public anon key — no service-role key is ever exposed).
- Because migrations `001`–`005` have not yet been executed in the live Supabase project, `fetchOrFallback()` cleanly falls back to the structured MOUAU-exclusive seed catalog in `lib/data/seedCatalog.js`.
- As soon as the migrations below are applied, public pages will automatically serve live Supabase Postgres records without code changes.

---

## Required Steps to Activate Live Supabase Public Data
Run the SQL migration files **in order** inside your Supabase Dashboard → **SQL Editor**:

1. `supabase/migrations/001_milestone1_public_schema.sql` — Creates public tables, extends `profiles`, and creates `public_profiles` view.
2. `supabase/migrations/002_milestone1_rls_policies.sql` — Enables RLS and grants `anon` `SELECT` only on `published` / `is_public` records.
3. `supabase/migrations/003_seed_public_content.sql` — Initial public sample seed records.
4. `supabase/migrations/004_remove_absu_scope.sql` — Forward migration removing ABSU sample records so seeded data is 100% MOUAU/Umudike-focused.
5. `supabase/migrations/011_allow_guest_reports.sql` — Adds `target_title` / `is_guest_report` columns and constrained `anon` `INSERT` policy for spam-protected guest safety reports (with no `anon` `SELECT`).
6. `supabase/migrations/012_public_content_moderation_cleanup.sql` — Forward content moderation cleanup for public listings.
7. `supabase/migrations/013_phase2_verification_and_deletion.sql` — Adds `public.verification_requests` and `public.account_deletion_requests` tables with strict owner-only RLS.

### Recommended Security Hardening on `public.profiles`
After running `001` and `002`, verify in Supabase → **Authentication → Policies** that `anon` does **not** have a broad `SELECT` policy on `public.profiles` (only `public.public_profiles` should be readable by `anon`).
