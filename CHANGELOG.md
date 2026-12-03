# Changelog — MOUAU Connect

## Phase 1 Public QA & Content Moderation (`phase-1-public-qa`) (2026-12-03)
### Improved
- Added `lib/utils/contentStatus.js` (`isDeadlineExpired`, `isEventPast`, `tagSampleItems`, `isCleanPublicText`) to prevent expired jobs, past events, and test/inappropriate text from appearing as active public content.
- Updated `lib/data/publicQueries.js` to tag fallback catalog items with `is_sample: true`, filter out test/inappropriate public text, and sort active/upcoming listings ahead of expired/past ones.
- Updated `app/page.jsx`, `app/(public)/jobs/page.jsx`, and `app/(public)/events/page.jsx` so expired vacancies and past events are archived in dedicated sections and never presented as active/upcoming on the homepage.
- Updated `components/cards/PublicCards.jsx` to show transparent `Sample`, `Expired`, and `Past Event` badges and suppress unverified sample engagement numbers.
- Added forward moderation cleanup migration `supabase/migrations/012_public_content_moderation_cleanup.sql`.

---

## Phase 5 — Jobs, Events & Opportunities Workflows (2026-12-02)
### Added
- Forward SQL migration `supabase/migrations/008_phase5_jobs_and_events.sql`:
  - Added `public.job_applications` and `public.event_rsvps` tables with strict RLS and explicit role grants.
- Interactive Job Applications (`JobDetailActions`) on `/jobs/[slug]` and Event RSVPs (`EventDetailActions`) on `/events/[slug]`.
- Dashboard modules: `/dashboard/applications` (My Job Applications) and `/dashboard/events` (My Events).
- Data client `lib/data/workflowsClient.js`.

---

## Phase 4 — Marketplace & Local Commerce (2026-12-02)
### Added
- Forward SQL migration `supabase/migrations/007_phase4_marketplace_commerce.sql`:
  - Added `seller_username` and owner-scoped `SELECT`/`INSERT`/`UPDATE`/`DELETE` RLS policies on `public.marketplace_listings`.
  - Added `public.saved_items` wishlist table with owner-only RLS.
  - Configured `marketplace` Supabase Storage bucket with public read and seller-scoped upload/delete policies.
- Interactive Marketplace actions (`ProductDetailActions`, `PublishProductTrigger`) wired to live messaging, wishlist saving, and safety reporting (`public.reports`).
- Dashboard modules: `/dashboard/products` (Publish & Manage Listings) and `/dashboard/saved` (Wishlist & Bookmarks).
- Data client `lib/data/marketplaceClient.js`.

---

## Phase 3 — Social Networking & Communities (2026-12-02)
### Added
- Forward SQL migration `supabase/migrations/006_phase3_social_and_communities.sql`:
  - Added `user_follows`, `community_memberships`, `community_posts`, `community_post_likes`, `community_post_comments`, and `direct_messages` tables with strict RLS and automatic like/comment count triggers.
- Interactive Social & Community UI:
  - Live Follow/Unfollow + follower count + Direct Message launcher on `/people/[username]` (`PublicProfileActions`).
  - Interactive `CommunityInteractiveHub` on `/communities/[slug]` (Join/Leave, Post Composer, Likes, Comments, Delete).
  - Dashboard modules: `/dashboard/communities` (Joined Communities & Following), `/dashboard/posts` (My Posts), and `/dashboard/messages` (Private Direct Messages).
- Data client `lib/data/socialClient.js` logging social actions to `account_activities`.

---

## Phase 2 — Authentication & User Management (2026-12-02)
### Added
- Forward SQL migration `supabase/migrations/005_phase2_auth_and_profiles.sql`:
  - Extended `public.profiles` with `account_category`, `faculty`, `cover_url`, `privacy_settings`, `notification_settings`, `updated_at`, and case-insensitive unique username index.
  - Added `public.account_activities` table with user-scoped RLS.
  - Added `on_auth_user_created` trigger to auto-provision profiles on signup.
  - Added `public.is_username_available` RPC for safe username checks.
  - Configured `avatars` and `covers` Supabase Storage buckets with owner-scoped write policies.
- Authentication routes & flows:
  - `/auth/callback` for PKCE email verification.
  - `/reset-password` and `ResetPasswordForm` for password recovery completion.
  - Upgraded `/signup` to support all 7 inclusive community categories, unique username validation, confirm password, strength meter, conditional academic fields, optional avatar/bio, and email verification state with resend support.
  - Upgraded `/login` with unverified-email detection, resend verification button, and safe return-URL redirects.
- Personal User Dashboard (`/dashboard`):
  - `DashboardShell` with private route protection and extensible Phase 3–5 module slots.
  - `/dashboard` (Overview: welcome, profile completion checklist, stats, recent activity).
  - `/dashboard/profile` (My Profile: cover & avatar uploaders, bio, interests editor, account category & conditional academic fields).
  - `/dashboard/account` (My Account: verification status, password change, privacy & notification preferences, sign out).
  - `/dashboard/activity` (Account Activity: creation/sign-in timestamps and chronological activity log).
- Authenticated UI & Public Profile integration:
  - `UserMenuDropdown` in `PublicNavbar` and authenticated controls in `MobileNavDrawer`.
  - Enhanced `/people/[username]` with cover banner, avatar, join date, privacy-safe fields, and `PublicProfileActions` (self-edit shortcut).
- Documentation suite: `MASTER_ROADMAP.md`, `IMPLEMENTATION_STATUS.md`, `AUTHENTICATION.md`, `USER_PROFILES.md`, `DATABASE_SCHEMA.md`, `CHANGELOG.md`.

### Security
- Added `sanitizeNextUrl()` across `AuthGateProvider`, `AuthPromptModal`, `ProtectedActionButton`, `LoginForm`, `SignupForm`, and `/auth/callback` to prevent open-redirect vulnerabilities.
- Enforced strict RLS on `public.profiles`, `public.account_activities`, and storage buckets; `public_profiles` view filters private fields at the database layer.

---

## Phase 1 — Explore-First Public Experience
- Implemented public homepage, global search, 11 public directories + detail pages, guest auth prompts, and initial Supabase migrations (`001`–`004`).
- Modernized UI design system with mature dark forest palette, MOUAU green accents, and crisp vector icons.
