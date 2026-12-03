# MOUAU Connect — Master Roadmap

> *"Connecting People. Creating Opportunities. Building Communities."*

**Geographic Scope:** Exclusively focused on Michael Okpara University of Agriculture, Umudike (MOUAU) and surrounding communities (Umudike, 82 Bus Stop, Ndoro, Ahiaeke, Umuahia, and remote opportunities for the community).

**Core Product Philosophy:** **Explore First, Register to Participate.** Public browsing remains open to guests across all phases.

---

## Phase 1: Explore-First Public Experience — **COMPLETED & QA VERIFIED**
- Public homepage, Global Search (`/search`), and 11 public directories (`Marketplace`, `Jobs`, `Events`, `People`, `Communities`, `Services`, `Accommodation`, `Opportunities`, `Bloggers`, `Lost & Found`, `Food & Businesses`) with public detail pages.
- Guest authentication prompts (`AuthGateProvider`, `AuthPromptModal`, `ProtectedActionButton`).
- Expired-job & past-event archiving, transparent `Sample` data labeling, and public content moderation (`phase-1-public-qa`, migration `012`).
- Initial Supabase schema, RLS policies, and seed catalog (`001`–`004`).

## Phase 2: Authentication & User Management — **COMPLETED**
- Inclusive 7-category user registration (Students, Graduates/Alumni, Umudike Residents, Business Owners, Employers, Service Providers, Other Community Members).
- Unique username validation, password strength enforcement, email verification (`/auth/callback`), login, password recovery (`/forgot-password`, `/reset-password`), persistent PKCE sessions, and logout.
- Public & private user profiles with avatar/cover uploads, interests, privacy controls, and zero private-data exposure on public routes.
- Protected Personal User Dashboard (`/dashboard`, `/dashboard/profile`, `/dashboard/account`, `/dashboard/activity`) with extensible navigation slots for Phases 3–5.
- Authenticated navbar with User Avatar Dropdown and safe internal return-URL handling.
- Forward migration `005_phase2_auth_and_profiles.sql`.

## Phase 3: Social Networking & Communities — **COMPLETED**
- Follow/unfollow people with live follower counts on public profiles (`/people/[username]`).
- Join/leave communities, publish community posts, like/unlike posts, and write comments on `/communities/[slug]` (publicly readable under Explore-First).
- Private direct messaging (`/dashboard/messages`) with Inbox/Sent views and read tracking.
- Dashboard modules: **My Communities & Network** (`/dashboard/communities`), **My Posts** (`/dashboard/posts`), and **Messages** (`/dashboard/messages`).
- Forward migration `006_phase3_social_and_communities.sql`.

## Phase 4: Marketplace & Local Commerce — **COMPLETED**
- Authenticated product publishing with optional photo upload (`marketplace` Storage bucket), seller status controls (Mark Sold / Relist / Delete) in `/dashboard/products`.
- Live wishlist/saving (`saved_items`) on `/marketplace/[slug]` and `/dashboard/saved`.
- Direct seller messaging and real safety reporting (`public.reports`) on product detail pages.
- Forward migration `007_phase4_marketplace_commerce.sql`.

## Phase 5: Jobs, Events & Opportunities Workflows — **COMPLETED**
- Direct job application submission & tracking (`job_applications`) on `/jobs/[slug]` and `/dashboard/applications` (with withdraw support and safety reporting).
- Live Event RSVP (`Going` / `Interested`) on `/events/[slug]` and `/dashboard/events` with real attendance counters.
- Forward migration `008_phase5_jobs_and_events.sql` with strict RLS and explicit grants.
