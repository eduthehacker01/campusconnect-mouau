# Security Architecture — MOUAU Connect (Phase 2)

## 1. Authentication & Credential Hygiene
- **Supabase Auth (PKCE):** Configured in `lib/supabase/client.js` with `flowType: "pkce"`, `persistSession: true`, `autoRefreshToken: true`, and `detectSessionInUrl: true`.
- **Zero Service-Role Exposure:** Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are used in client code. No service-role keys exist in the repository or frontend bundle.
- **No Plaintext Passwords:** All passwords are handled exclusively by Supabase Auth (`signUp`, `signInWithPassword`, `resetPasswordForEmail`, `updateUser`).
- **Safe Redirect Sanitization:** All `?next=` return URLs pass through `sanitizeNextUrl()` in `lib/utils/auth.js`, blocking open redirects (`//evil.com`, `http://`, `https://`, `javascript:`) and auth-page redirect loops.

## 2. Row Level Security (RLS) Matrix

| Table / View | `anon` (Guest) | `authenticated` (Owner) | Protection Goal |
| :--- | :--- | :--- | :--- |
| `public.profiles` | No access | `SELECT`, `INSERT`, `UPDATE` where `auth.uid() = id` | Prevents exposing private email, matric number, KYC docs, and notification settings; prevents editing other users' profiles |
| `public.public_profiles` | `SELECT` only | `SELECT` only | Privacy-filtered view omitting `is_public = false` rows and evaluating `privacy_settings` flags in SQL |
| `public.account_activities` | No access | `SELECT`, `INSERT` where `auth.uid() = user_id` | Private per-user security/account audit trail |
| `public.verification_requests` | No access | `SELECT` own; `INSERT` only where `auth.uid() = user_id AND status = 'pending' AND reviewer_notes IS NULL` | Prevents users from self-approving verification badges |
| `public.account_deletion_requests` | No access | `SELECT` own; `INSERT` `pending`; `UPDATE` own `pending` → `cancelled` | Prevents tampering with other users' deletion requests or forging `processed` state |

## 3. Storage & File Upload Security
- **Client Validation (`lib/data/profileClient.js`):** Strictly enforces `image/jpeg`, `image/png`, `image/webp` and `<= 3MB` file size for avatars and cover banners.
- **Server-Side Storage RLS (`005_phase2_auth_and_profiles.sql`):** Public read on `avatars` and `covers`, while `INSERT`, `UPDATE`, and `DELETE` are strictly restricted to `(storage.foldername(name))[1] = auth.uid()::text`.

## 4. Public vs. Protected Route Separation
- **Public browsing is never blocked:** All routes under `app/(public)/*` and `/` remain accessible to guests.
- **Protected dashboard guard:** `DashboardShell` checks `sessionChecked && !isAuthenticated` and redirects unauthenticated requests to `/login?next=<encodedPath>`.
- **Action-specific guest prompts:** `AuthPromptModal` intercepts protected actions on public pages (Message, Follow, Save, Apply, Join Community, RSVP, Publish, Contact Seller) and preserves the return URL.
