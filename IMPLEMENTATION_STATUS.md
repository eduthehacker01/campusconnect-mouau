# MOUAU Connect — Implementation Status

**Current Phase:** Phase 1 — Public / Guest Experience  
**Last Updated:** 2026-12-02  
**Geographical Scope:** MOUAU, Umudike & surrounding communities (exclusive)

---

## Feature Checklist

| Area | Status | Notes |
| :--- | :---: | :--- |
| Explore-First Public Navigation (`PublicNavbar`, `ExploreDropdown`, `MobileNavDrawer`) | Complete | All 8 Explore links + primary links use `<Link>`; zero auth redirects |
| Public Homepage (`/`) | Complete | Hero, search, Explore grid, featured products, jobs, events, services, articles, businesses, communities, CTA |
| Marketplace (`/marketplace`, `/marketplace/[slug]`) | Complete | Category pills, location, min/max price, sorting, product previews, related items, guest report |
| Jobs (`/jobs`, `/jobs/[slug]`) | Complete | 6 employment types, location filter, salary/hours, application instructions, anti-scam notice, guest report |
| Events (`/events`, `/events/[slug]`) | Complete | Flyers, categories, venue/date/fee, organiser info, upcoming events, auth-gated RSVP |
| People (`/people`, `/people/[username]`) | Complete | Interest & location search, public profile view, auth-gated Follow/Message |
| Communities (`/communities`, `/communities/[slug]`) | Complete | Category filter, public discussion preview, auth-gated Join/Post/Comment |
| Services (`/services`, `/services/[slug]`) | Complete | Category/location filters, provider info, ratings, auth-gated Contact |
| Accommodation (`/accommodation`, `/accommodation/[slug]`) | Complete | Type/location/price/sort filters, amenities, anti-scam notice, guest report |
| Opportunities (`/opportunities`, `/opportunities/[slug]`) | Complete | 7 opportunity types, eligibility, deadlines, official external links |
| Bloggers & Articles (`/bloggers`, `/bloggers/[username]`, `/bloggers/articles/[slug]`) | Complete | Public blogger profiles and full readable articles without login |
| Lost & Found (`/lost-and-found`, `/lost-and-found/[slug]`) | Complete | `LOST` / `FOUND` filter, location search, public contact instructions |
| Food & Businesses (`/food-and-businesses`, `/food-and-businesses/[slug]`) | Complete | Business profiles, opening hours, menus & service pricing |
| Global Search (`/search`) | Complete | Categorized search across all 11 public domains with counts & empty states |
| Auth Entry Points (`/login`, `/signup`, `/forgot-password`) | Complete | Validation, Supabase Auth wiring, `?next=` return URL, Back to Exploring link |
| Action-Specific Auth Prompts (`AuthPromptModal`) | Complete | Dismissible via `✕`, backdrop, `Escape`, or "Continue browsing" |
| Lightweight Guest Reporting (`/api/reports`, `ReportListingButton`) | Complete | Honeypot, minimum fill-time check, per-IP rate limit (5 / 15 min) |
| Loading Skeletons & Error Boundary (`app/loading.jsx`, `app/(public)/loading.jsx`, `app/error.jsx`) | Complete | Matches dark forest theme |
| Live Supabase Public Tables (`001`–`005` migrations) | Pending SQL Execution | Migrations ready in `supabase/migrations/`; app safely uses `seedCatalog.js` fallback until executed |

---

## Known Outstanding Items
1. **Apply Supabase SQL Migrations (`001`–`005`):** Must be executed in the Supabase SQL Editor (see `DATABASE_STATUS.md`).
2. **Lock Down `profiles` Table RLS:** Live check showed `public.profiles` is currently readable by `anon`; apply `001` + `002` and restrict direct `anon` reads on `profiles` in favour of the `public_profiles` view.
3. **Interactive Headless/Desktop Chrome Visual Verification:** Local Chrome DevTools remote debugging was not active in this environment; production build and live HTTP/API verification were run instead.
4. **Vercel Production Domain:** Ensure the Vercel project's `main` branch deployment is active and always inspect the unhashed production domain rather than older hashed preview URLs.
