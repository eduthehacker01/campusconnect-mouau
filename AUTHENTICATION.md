# Authentication Architecture — MOUAU Connect

## Overview
MOUAU Connect uses **Supabase Auth** with PKCE (`flowType: "pkce"`) and persistent browser sessions (`persistSession: true`, `autoRefreshToken: true`, `detectSessionInUrl: true`) configured in `lib/supabase/client.js`. Passwords are never stored or hashed in application code, and no Supabase service-role key is ever exposed to the frontend.

## Auth Routes
| Route | Purpose |
| --- | --- |
| `/signup` | Inclusive 7-category registration with unique username check, password strength check, conditional academic fields, optional photo/bio, and email verification prompt. |
| `/login` | Email + password sign-in, visibility toggle, unverified-email detection with resend link, and safe internal return-URL redirect. |
| `/auth/callback` | Exchanges PKCE `code` via `supabase.auth.exchangeCodeForSession(code)` after email verification and redirects to the sanitized `next` path (default `/dashboard`). |
| `/forgot-password` | Sends Supabase password recovery email redirecting to `/reset-password`. |
| `/reset-password` | Handles recovery sessions, validates new password strength + confirmation, updates password via `supabase.auth.updateUser`, and logs `password_reset` activity. |

## Session State & Context (`AuthGateProvider`)
`components/auth/AuthGateProvider.jsx` wraps the entire app in `app/layout.jsx` and provides:
- `session`, `user`, `profile`, `profileLoading`
- `isAuthenticated`, `isEmailVerified`, `sessionChecked`
- `refreshProfile()` — reloads the user's private row from `public.profiles`
- `openAuthPrompt({ title, message, nextUrl })`, `closeAuthPrompt()`
- `signOut()`, `showToast(message)`

## Protected Route Guard
All routes under `app/(dashboard)/dashboard/*` are wrapped in `DashboardShell` (`components/dashboard/DashboardShell.jsx`).
- While `sessionChecked` is `false`, a neutral loading spinner is shown.
- If `sessionChecked && !isAuthenticated`, the user is redirected via `router.replace('/login?next=<encodedPath>')`.
- All database reads/writes on `profiles`, `account_activities`, and storage buckets are enforced server-side by Supabase Row Level Security (`auth.uid() = id`).

## Safe Return-URL Handling
All `next` query parameters are validated through `sanitizeNextUrl()` in `lib/utils/auth.js`:
- Must begin with a single `/` (blocks `//evil.com`, `http://`, `https://`, `javascript:`).
- Blocks redirect loops back into `/login`, `/signup`, `/forgot-password`, `/reset-password`, or `/auth/callback`.

## Supabase Dashboard Configuration Required
In your Supabase project under **Authentication → URL Configuration**:
- Set **Site URL** to your production domain (e.g., `https://campusconnect-mouau-git-main-eduthehakeer.vercel.app`).
- Add Redirect URLs:
  - `https://<your-domain>/auth/callback`
  - `https://<your-domain>/reset-password`
  - `http://localhost:3000/auth/callback`
  - `http://localhost:3000/reset-password`
