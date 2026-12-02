# MOUAU Connect

> *"Connecting People. Creating Opportunities. Building Communities."*

**MOUAU Connect** is a community-driven digital platform connecting students, graduates, young people, residents, local businesses, employers, and service providers around **Michael Okpara University of Agriculture, Umudike (MOUAU)** and its surrounding communities (Umudike, 82 Bus Stop, Ndoro, Ahiaeke, and Umuahia).

## Architecture & Scope (Milestone 1 — Explore-First Public Experience)

- **Framework:** Next.js 15 (App Router) + React 19 + Tailwind CSS + Supabase
- **Explore-First Browsing:** All public navigation links, Explore directories, and detail pages are accessible without signing up or logging in.
- **Action-Specific Authentication Prompts:** Registration or login is only requested when a guest attempts an account-required action (e.g., contacting a seller, messaging, following, saving listings, applying via the platform, joining a community, RSVPing to an event, or publishing content).

### Public Sections
- **Home (`/`)** & **Global Search (`/search`)**
- **Marketplace** (`/marketplace`, `/marketplace/[slug]`)
- **Jobs** (`/jobs`, `/jobs/[slug]`)
- **Events** (`/events`, `/events/[slug]`)
- **Explore Directories:**
  - People (`/people`, `/people/[username]`)
  - Communities (`/communities`, `/communities/[slug]`)
  - Services (`/services`, `/services/[slug]`)
  - Accommodation (`/accommodation`, `/accommodation/[slug]`)
  - Opportunities (`/opportunities`, `/opportunities/[slug]`)
  - Bloggers & Public Articles (`/bloggers`, `/bloggers/[username]`, `/bloggers/articles/[slug]`)
  - Lost & Found (`/lost-and-found`, `/lost-and-found/[slug]`)
  - Food & Businesses (`/food-and-businesses`, `/food-and-businesses/[slug]`)
- **Authentication Entry Points:** `/login`, `/signup`, `/forgot-password`

## Local Setup

1. Copy `.env.local.example` to `.env.local` and configure your Supabase project values:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
2. Install dependencies and start the development server:
   ```bash
   npm install
   npm run dev
   ```
3. Apply the SQL migrations in `supabase/migrations/` in order (`001` → `004`) inside your Supabase SQL Editor.
