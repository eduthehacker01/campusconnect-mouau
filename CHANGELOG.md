# Changelog — MOUAU Connect

## Phase 2, Phase 1 & Main Integration (2026-12-03 → 2026-12-04)
- Integrated `phase-1-guest-finalisation` (`ce49e4e`) and latest `origin/main` (`43df51c`) into `phase-2-auth-user-management`:
  - Preserved Phase 1 loading skeletons (`app/loading.jsx`, `app/(public)/loading.jsx`), error boundary (`app/error.jsx`), spam-protected guest reporting (`/api/reports`, `ReportListingButton`, `011_allow_guest_reports.sql`), Marketplace & Accommodation sorting, product preview frames, `UrlFilterBar` state sync, and `overflow-x-clip` mobile guard.
  - Preserved Phase 2 authentication, profile management, dashboard overview cards (Saved Items, My Listings, Notifications & Quick Actions), Account Settings (Update Email, Community Verification Foundation, Account Deletion Request), `013_phase2_verification_and_deletion.sql`, and `docs/` documentation suite.
  - Preserved opaque solid dark forest-green (`#0b140c`) responsive header dropdowns with mobile backdrop and accessible close controls alongside `origin/main`'s mobile bottom navigation, scroll-close dropdown behavior, PWA/SEO/OpenGraph updates, and WhatsApp-style messenger improvements.

## Phase 1 Public QA & Content Moderation (`phase-1-public-qa`) (2026-12-03)
### Improved
- Added `lib/utils/contentStatus.js` (`isDeadlineExpired`, `isEventPast`, `tagSampleItems`, `isCleanPublicText`) to prevent expired jobs, past events, and test/inappropriate text from appearing as active public content.
- Updated `lib/data/publicQueries.js` to tag fallback catalog items with `is_sample: true`, filter out test/inappropriate public text, and sort active/upcoming listings ahead of expired/past ones.
- Updated `app/page.jsx`, `app/(public)/jobs/page.jsx`, and `app/(public)/events/page.jsx` so expired vacancies and past events are archived in dedicated sections and never presented as active/upcoming on the homepage.
- Updated `components/cards/PublicCards.jsx` to show transparent `Sample`, `Expired`, and `Past Event` badges and suppress unverified sample engagement numbers.
- Added forward moderation cleanup migration `supabase/migrations/012_public_content_moderation_cleanup.sql`.

---

## Phase 5 — Jobs, Events & Opportunities Workflows (2026-12-02)
- Forward SQL migrations `008_phase5_jobs_and_events.sql`, `009_phase5_job_posting.sql`, `010_phase6_publishing_and_notifications.sql`.
- Interactive Job Applications (`JobDetailActions`), Event RSVPs (`EventDetailActions`), live publishing, and Navbar Notifications.

## Phase 4 — Marketplace & Local Commerce (2026-12-02)
- Forward SQL migration `007_phase4_marketplace_commerce.sql`, `ProductDetailActions`, `/dashboard/products`, and `/dashboard/saved`.

## Phase 3 — Social Networking & Communities (2026-12-02)
- Forward SQL migration `006_phase3_social_and_communities.sql`, `PublicProfileActions`, `CommunityInteractiveHub`, `/dashboard/communities`, `/dashboard/posts`, and `/dashboard/messages`.

## Phase 2 — Authentication & User Management (2026-12-02 → 2026-12-03)
- Forward SQL migrations `005_phase2_auth_and_profiles.sql` and `013_phase2_verification_and_deletion.sql`.
- Inclusive 7-category signup, login, PKCE `/auth/callback`, `/forgot-password`, `/reset-password`, `/dashboard`, `/dashboard/profile`, `/dashboard/account`, `/dashboard/activity`, and `docs/SECURITY.md`.

## Phase 1 — Explore-First Public Experience & Finalisation (2026-11-26 → 2026-12-02)
- Implemented public homepage, Global Search, 11 public directories + detail pages, guest auth prompts, and initial Supabase migrations (`001`–`004`, `011_allow_guest_reports.sql`, `012_public_content_moderation_cleanup.sql`).
- Added loading skeletons, error boundary, spam-protected guest reporting, Marketplace & Accommodation sorting, product previews, and exclusive MOUAU & Umudike scope.
