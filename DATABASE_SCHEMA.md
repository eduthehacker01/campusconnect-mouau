# Database Schema — MOUAU Connect

All SQL migrations are stored in `supabase/migrations/` and must be applied strictly in forward order (`001` → `005`). Existing migrations are never rewritten.

## Migration History
1. `001_milestone1_public_schema.sql` — Initial public tables (`marketplace_listings`, `jobs`, `events`, `communities`, `services`, `accommodations`, `opportunities`, `blog_articles`, `lost_and_found_items`, `businesses`, `business_menu_items`, `reports`) and initial `public_profiles` view.
2. `002_milestone1_rls_policies.sql` — Public read-only RLS policies for published rows and authenticated insert policy for `reports`.
3. `003_seed_public_content.sql` — Phase 1 sample public content.
4. `004_remove_absu_scope.sql` — Forward cleanup focusing seed data exclusively on MOUAU & Umudike.
5. `005_phase2_auth_and_profiles.sql` — Phase 2 user management, profiles, activity log, RLS, triggers, and storage buckets.

## Phase 2 Schema Additions (`005_phase2_auth_and_profiles.sql`)

### `public.profiles` (Extended)
- `account_category text` — One of the 7 inclusive community categories.
- `faculty text` — Optional MOUAU college/faculty.
- `cover_url text` — Public URL of user's cover banner in `covers` bucket.
- `privacy_settings jsonb` — `{ show_location, show_academic_info, show_interests }`.
- `notification_settings jsonb` — `{ email_updates, security_alerts, community_digest, opportunity_alerts }`.
- `updated_at timestamptz` — Auto-maintained by `trg_profiles_updated_at`.
- Case-insensitive unique index `profiles_username_lower_unique_idx` on `lower(username)`.

### `public.account_activities` (New)
- `id uuid primary key`
- `user_id uuid references auth.users(id) on delete cascade`
- `event_type text not null` (e.g., `account_created`, `profile_updated`, `avatar_updated`, `cover_updated`, `password_changed`, `password_reset`, `preferences_updated`)
- `description text not null`
- `metadata jsonb`
- `created_at timestamptz`

### Functions, Triggers & Views
- `public.handle_new_user()` + `on_auth_user_created` trigger: automatically creates a `public.profiles` row and initial `account_created` activity entry upon Supabase Auth signup.
- `public.is_username_available(candidate text)`: `SECURITY DEFINER` RPC allowing anonymous or authenticated users to check username availability without querying `public.profiles`.
- `public.public_profiles` view: privacy-filtered public projection of `public.profiles` where `is_public = true`.

### Row Level Security & Storage Policies
- `public.profiles`: `SELECT`, `INSERT`, `UPDATE` strictly restricted to `auth.uid() = id`.
- `public.account_activities`: `SELECT`, `INSERT` strictly restricted to `auth.uid() = user_id`.
- Storage buckets `avatars` and `covers`: public `SELECT`; `INSERT`/`UPDATE`/`DELETE` restricted to authenticated owners inside their own `{auth.uid()}/` folder.
