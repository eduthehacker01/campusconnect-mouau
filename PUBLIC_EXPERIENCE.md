# MOUAU Connect — Public / Guest Experience Specification

## Design Philosophy: Explore First, Register to Participate
Visitors can browse the entire public MOUAU Connect platform without creating an account or logging in. Authentication checks are strictly **action-specific**, never navigation-specific.

---

## Public Navigation Map

### Desktop Navbar (`PublicNavbar`)
- **Home** → `/`
- **Marketplace** → `/marketplace`
- **Jobs** → `/jobs`
- **Events** → `/events`
- **Explore (dropdown):**
  - **People** → `/people`
  - **Communities** → `/communities`
  - **Services** → `/services`
  - **Accommodation** → `/accommodation`
  - **Opportunities** → `/opportunities`
  - **Bloggers** → `/bloggers`
  - **Lost & Found** → `/lost-and-found`
  - **Food & Businesses** → `/food-and-businesses`
- **Search** → `/search?q=...`
- **Log In** → `/login`
- **Sign Up** → `/signup`

### Mobile Navigation (`MobileNavDrawer`)
- Accessible drawer on viewports `< 1024px` with quick search, primary links, collapsible Explore accordion, and Log In / Sign Up links.

---

## Guest Permissions vs. Auth-Required Actions

| Capability | Guest Allowed? | Behaviour |
| :--- | :---: | :--- |
| Navigate all public pages & detail views | Yes | Direct `<Link>` navigation |
| Search, filter by category/location/price, and sort | Yes | URL-synced `searchParams` |
| Read full blog articles, menus, job requirements & instructions | Yes | Full public access |
| Report a suspicious listing (`ReportListingButton`) | Yes | Lightweight modal with honeypot, timing check & rate limit |
| Contact Seller / Message / Contact Provider / Contact Lister | Auth Prompt | Dismissible `AuthPromptModal` with Create Free Account & Log In |
| Save / Bookmark product or opportunity | Auth Prompt | Dismissible `AuthPromptModal` |
| Apply for a job via platform | Auth Prompt | Dismissible `AuthPromptModal` |
| Follow user / blogger, Join community, RSVP to event | Auth Prompt | Dismissible `AuthPromptModal` |
| Publish product, job, event, service, listing, or comment | Auth Prompt | Dismissible `AuthPromptModal` |

---

## Supported Locations (MOUAU-Exclusive)
- `All Locations`
- `MOUAU, Umudike`
- `82 Bus Stop & Ndoro`
- `Umuahia & Surroundings`
- `Remote`
