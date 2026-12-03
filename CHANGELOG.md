# Changelog — MOUAU Connect

## Phase 2 & Phase 1 Integration (2026-12-03)
- Integrated `phase-1-guest-finalisation` (`ce49e4e`) into `phase-2-auth-user-management` (`e3022d1`), combining both implementations:
  - Preserved Phase 1 loading skeletons (`app/loading.jsx`, `app/(public)/loading.jsx`), error boundary (`app/error.jsx`), spam-protected guest reporting (`/api/reports`, `ReportListingButton`, `013_allow_guest_reports.sql`), Marketplace & Accommodation sorting, product preview frames, `UrlFilterBar` state sync, and `overflow-x-clip` mobile guard.
  - Preserved Phase 2 authentication, profile management, dashboard overview cards (Saved Items, My Listings, Notifications & Quick Actions), Account Settings (Update Email, Community Verification Foundation, Account Deletion Request), `011_phase2_verification_and_deletion.sql`, and `docs/` documentation suite.

---

## Phase 5 — Jobs, Events & Opportunities Workflows (2026-12-02)
- Forward SQL migrations `008_phase5_jobs_and_events.sql`, `009_phase5_job_posting.sql`, `010_phase6_publishing_and_notifications.sql`.
- Interactive Job Applications (`JobDetailActions`), Event RSVPs (`EventDetailActions`), live publishing, and Navbar Notifications.

## Phase 4 — Marketplace & Local Commerce (2026-12-02)
- Forward SQL migration `007_phase4_marketplace_commerce.sql`, `ProductDetailActions`, `/dashboard/products`, and `/dashboard/saved`.

## Phase 3 — Social Networking & Communities (2026-12-02)
- Forward SQL migration `006_phase3_social_and_communities.sql`, `PublicProfileActions`, `CommunityInteractiveHub`, `/dashboard/communities`, `/dashboard/posts`, and `/dashboard/messages`.

## Phase 2 — Authentication & User Management (2026-12-02 → 2026-12-03)
- Forward SQL migrations `005_phase2_auth_and_profiles.sql` and `011_phase2_verification_and_deletion.sql`.
- Inclusive 7-category signup, login, PKCE `/auth/callback`, `/forgot-password`, `/reset-password`, `/dashboard`, `/dashboard/profile`, `/dashboard/account`, `/dashboard/activity`, and `docs/SECURITY.md`.

## Phase 1 — Explore-First Public Experience & Finalisation (2026-11-26 → 2026-12-02)
- Implemented public homepage, Global Search, 11 public directories + detail pages, guest auth prompts, and initial Supabase migrations (`001`–`004`, `013_allow_guest_reports.sql`).
- Added loading skeletons, error boundary, spam-protected guest reporting, Marketplace & Accommodation sorting, product previews, and exclusive MOUAU & Umudike scope.
