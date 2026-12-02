# Changelog — MOUAU Connect

## Phase 1 Finalisation (2026-12-02)
- **Added App Router Loading & Error States:** Created `app/loading.jsx`, `app/(public)/loading.jsx`, and `app/error.jsx` matching the dark forest & MOUAU green/gold design system.
- **Added Lightweight Guest Reporting with Spam Protection:**
  - Created `app/api/reports/route.js` with honeypot validation, minimum form interaction timing check, strict payload validation, and per-IP sliding-window rate limiting (5 reports / 15 min).
  - Created `components/ui/ReportListingButton.jsx` and wired it into Marketplace, Jobs, and Accommodation detail pages so guests can report suspicious listings without logging in.
  - Added forward migration `supabase/migrations/005_allow_guest_reports.sql`.
- **Improved Marketplace & Accommodation Discovery:**
  - Added URL-synced sorting (`Newest First`, `Featured First`, `Price: Low to High`, `Price: High to Low`) in `UrlFilterBar` and `lib/data/publicQueries.js`.
  - Fixed filter input state sync bug in `UrlFilterBar` when resetting filters or navigating via browser history/navbar search.
  - Added visual product preview headers to `ProductCard` and `/marketplace/[slug]`.
  - Added `overflow-x-clip` guard to `PublicShell` to prevent horizontal overflow on 360px/390px screens while preserving sticky navigation.
- **Added Phase 1 Documentation Suite:** Created `MASTER_ROADMAP.md`, `IMPLEMENTATION_STATUS.md`, `PUBLIC_EXPERIENCE.md`, `DATABASE_STATUS.md`, and `CHANGELOG.md`.

## Earlier Milestone 1 Commits
- `7c481e2` — Modernised UI with mature buttons, refined dark forest palette, and crisp SVG icons.
- `b75cc22` — Focused MOUAU Connect exclusively on MOUAU & Umudike; removed all ABSU, Uturu, and Okigwe references and added forward migration `004_remove_absu_scope.sql`.
- `30e2d20` — Configured Vercel for Next.js and streamlined sign-up flow.
- `75f746e` — Implemented Milestone 1 Explore-First Next.js App Router architecture and removed registration-first navigation walls.
