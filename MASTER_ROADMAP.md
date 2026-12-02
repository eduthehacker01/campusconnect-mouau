# MOUAU Connect — Master Roadmap

> **Vision:** *"Connecting People. Creating Opportunities. Building Communities."*  
> **Geographical Focus:** Exclusively **Michael Okpara University of Agriculture, Umudike (MOUAU)** and its surrounding communities (Umudike, 82 Bus Stop, Ndoro, Ahiaeke, and Umuahia).  
> **Core Principle:** **Explore First, Register to Participate.**

---

## Phase 1: Public / Guest Experience (Current — Finalising)
Everything a visitor can discover and explore without creating an account:
- Explore-first public desktop & mobile navigation (`Home`, `Marketplace`, `Jobs`, `Events`, `Explore` dropdown, `Search`, `Log In`, `Sign Up`).
- Public Homepage with hero introduction, global search, Explore categories, featured products, jobs, events, services, blogger articles, local businesses, communities, and non-blocking registration CTA.
- Public list and detail pages for all 12 content domains + Global Search (`/search`).
- URL-synced search, category, location, price range, and sorting filters.
- Action-specific, dismissible authentication prompts (`AuthPromptModal`) for account-required actions.
- Lightweight, spam-protected guest listing reporting (`/api/reports`).
- Dedicated authentication entry points (`/login`, `/signup`, `/forgot-password`).
- Loading skeletons, error boundary, Supabase SQL migrations (`001`–`005`), and RLS policies.

## Phase 2: Authentication & User Management (Next)
- End-to-end Supabase Auth session handling (SSR cookie sessions via `@supabase/ssr`).
- User profile management, avatar uploads, college/department settings, and privacy controls (`is_public`).
- Student KYC submission, status tracking, and verification badge workflow.
- Password reset completion flow and protected route guards (for personal dashboard routes only — never public routes).

## Phase 3: Publishing, Saving & Interactive Participation
- Publish & manage Marketplace products (including 2-free-listing quota), Jobs, Events, Services, Accommodation, and Lost & Found alerts.
- Save/bookmark products, jobs, and opportunities.
- Event RSVPs (`Interested` / `Going`) with persistent counts.
- Follow users and bloggers; join communities and publish discussions/comments.

## Phase 4: Messaging, Notifications & Moderation
- Direct in-app messaging between buyers/sellers, applicants/employers, and community members.
- Notifications for messages, RSVPs, followed bloggers, and saved listings.
- Admin Trust & Safety dashboard for reviewing guest/user reports, KYC submissions, and promoted business listings.
