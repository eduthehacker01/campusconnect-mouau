# MOUAU Connect — Master Roadmap

> *"Connecting People. Creating Opportunities. Building Communities."*

**Geographic Scope:** Exclusively focused on Michael Okpara University of Agriculture, Umudike (MOUAU) and surrounding communities (Umudike, 82 Bus Stop, Ndoro, Ahiaeke, Umuahia, and remote opportunities for the community).

**Core Product Philosophy:** **Explore First, Register to Participate.** Public browsing remains open to guests across all phases.

---

## Phase 1: Explore-First Public Experience — **COMPLETED**
- Public homepage, Global Search (`/search`), and 11 public directories (`Marketplace`, `Jobs`, `Events`, `People`, `Communities`, `Services`, `Accommodation`, `Opportunities`, `Bloggers`, `Lost & Found`, `Food & Businesses`) with public detail pages.
- URL-synced filters, Marketplace & Accommodation sorting, product previews, loading skeletons, error boundary, and spam-protected guest listing reporting (`/api/reports`).
- Guest authentication prompts (`AuthGateProvider`, `AuthPromptModal`, `ProtectedActionButton`).
- Supabase schema, RLS policies, and seed catalog (`001`–`004`, `005_allow_guest_reports.sql`).

## Phase 2: Authentication & User Management — **COMPLETED**
- Inclusive 7-category user registration, unique username validation, password strength enforcement, PKCE email verification (`/auth/callback`), login, password recovery (`/forgot-password`, `/reset-password`), persistent sessions, and logout.
- Public & private user profiles with avatar/cover uploads, interests, privacy controls, and zero private-data exposure on public routes.
- Protected Personal User Dashboard (`/dashboard`, `/dashboard/profile`, `/dashboard/account`, `/dashboard/activity`) including Saved Items, My Listings, and Notifications overviews, Update Email, Community Verification Foundation (5 categories, manual review only), and Account Deletion Request workflow.
- Forward migrations `005_phase2_auth_and_profiles.sql` and `011_phase2_verification_and_deletion.sql`.

## Phase 3–6: Social, Commerce, Jobs, Events, Publishing & Notifications — **INTEGRATED ON SHARED BASE**
- Follow/unfollow, communities & discussions, direct messaging (`006`).
- Marketplace publishing & wishlist (`007`).
- Job applications, job posting, event RSVPs (`008`–`009`).
- Multi-domain live publishing & navbar notifications (`010`).
