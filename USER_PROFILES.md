# User Profiles & Privacy — MOUAU Connect

## Supported Account Categories
MOUAU Connect is open to the entire MOUAU & Umudike community (`lib/constants/accountCategories.js`):
1. `MOUAU Student` *(shows optional College/Faculty, Department, and Academic Level)*
2. `MOUAU Graduate/Alumni` *(shows optional College/Faculty and Department)*
3. `Resident Around Umudike`
4. `Business Owner`
5. `Employer`
6. `Service Provider`
7. `Other Community Member`

Academic fields are never required from non-students.

## Public vs. Private Profile Separation
- **Private table (`public.profiles`):** Readable and writable ONLY by the owning authenticated user (`auth.uid() = id`). Stores private fields such as `email`, `privacy_settings`, `notification_settings`, and optional KYC fields.
- **Public view (`public.public_profiles`):** Readable by `anon` and `authenticated` roles. Exposes only public-safe fields (`id`, `username`, `full_name`, `account_category`, `campus_location`, `college`, `faculty`, `department`, `level`, `bio`, `interests`, `avatar_url`, `cover_url`, `is_verified`, `created_at`) and automatically omits rows where `is_public = false`.
- **Per-field privacy controls:** `public_profiles` evaluates `privacy_settings` JSONB flags (`show_location`, `show_academic_info`, `show_interests`) inside SQL so hidden fields are returned as `null` / `{}` before leaving the database.

## Profile Editing & Media Uploads (`/dashboard/profile`)
- Users can edit their full name, unique `@username`, account category, location, biography, interests (up to 10 tags), and applicable academic details.
- **Avatar & Cover Uploads:** Uploaded directly to Supabase Storage buckets `avatars` and `covers` under `{user_id}/{timestamp}.{ext}`. Client validation enforces JPG/PNG/WebP and a 3MB maximum; Storage RLS policies restrict writes/deletes to the owner's `{user_id}/` folder.

## Public Profile Route (`/people/[username]`)
- Resolves real registered users from `public_profiles` first, falling back to Phase 1 seed profiles for demo accounts.
- Displays cover banner, avatar (or monogram), full name, `@username`, verified badge, account category, location, academic affiliation (if enabled), join date, biography, interests, and published articles.
- When viewing your own profile while signed in, `PublicProfileActions` swaps Follow/Message buttons for **Edit Profile** and **Account Settings**.
