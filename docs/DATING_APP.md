# MOUAU Connect Dating: Build & Setup Guide

A private, **18+**, **paid** section at `/dating`. Anyone can see the public landing page
(Explore-First). Profiles, likes, matches and chat are locked until the entry fee is paid.

## 1. How it works

| Step | What the user sees | What happens behind the scenes |
|------|--------------------|--------------------------------|
| 1 | Public landing page with price and safety info | No login needed to read it |
| 2 | "Log in to join" | Normal MOUAU Connect account (email login) |
| 3 | Paywall: **₦500 / month** | Paystack checkout opens (card, bank transfer, USSD) |
| 4 | Payment confirmed | Our **server** asks Paystack "was this really paid?" then unlocks 30 days |
| 5 | Create dating profile | Photo, nickname, age 18+, bio, interests |
| 6 | Discover, Like or Skip | Only profiles matching both people's preferences |
| 7 | Matches | When two people like each other, a **Chat** button opens Messenger |

### Why nobody can skip the fee
- The browser can **never** write `dating_access`. There is no insert/update policy for it.
- Only the server (using the Supabase service role key) writes access, and only after Paystack
  confirms: status is `success`, amount is at least ₦500, currency is NGN, the payment belongs to
  that exact user, and the payment reference has not been used before.
- Row Level Security blocks profiles, likes and matches for anyone without active access.
- A webhook (`/api/dating/webhook`) grants access even if the user closes the browser right
  after paying.

## 2. Files added

| File | Purpose |
|------|---------|
| `supabase/migrations/014_dating_section.sql` | Tables, security rules, matches function, photo bucket |
| `lib/constants/dating.js` | **Price lives here** (`DATING_FEE_NGN`), days of access, tags, report reasons |
| `lib/server/datingPayments.js` | Server-only payment verification and access granting |
| `app/api/dating/verify/route.js` | Called after checkout to confirm payment |
| `app/api/dating/webhook/route.js` | Paystack to us confirmation (signature checked) |
| `lib/data/datingClient.js` | Browser helpers (profile, photo upload, likes, matches, checkout) |
| `components/dating/*` | Landing, paywall, profile form, discover cards, matches |
| `app/(public)/dating/page.jsx` | The `/dating` route |

## 3. Colors

The dating section keeps the MOUAU dark-forest base and adds a **warm rose** accent so it feels
different from the green marketplace without clashing.

| Use | Color | Tailwind |
|-----|-------|----------|
| Page background | `#060c07` | `forest-950` (existing) |
| Cards | `#0b140c` | `forest-900` (existing) |
| Primary dating button | rose to pink gradient | `from-rose-500 to-pink-600` (`.btn-love`) |
| Highlights and tags | soft rose | `rose-200` / `rose-500/15` |
| Hero glow | rose haze | `bg-rose-500/20 blur-3xl` |
| Safety and links | MOUAU green | `brand-*` (existing) |

## 4. One-time setup (you do this)

### A. Run the SQL
Supabase dashboard, SQL Editor, paste the contents of `014_dating_section.sql`, then Run.

### B. Create a Paystack account
1. Sign up at paystack.com and complete business verification (needed to receive real money).
2. Go to **Settings, API Keys & Webhooks**. Copy the **Public key** and **Secret key**.
   Use the `pk_test_` / `sk_test_` keys first to try it with fake cards, then switch to `pk_live_` / `sk_live_`.
3. In the same page set the **Webhook URL** to:
   `https://campusconnect-mouau.vercel.app/api/dating/webhook`

### C. Add environment variables in Vercel
(Project, Settings, Environment Variables, then redeploy)

| Name | Value | Type |
|------|-------|------|
| `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` | your `pk_...` key | Config |
| `PAYSTACK_SECRET_KEY` | your `sk_...` key | **Secret** |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase, Settings, API, `service_role` key | **Secret** |

> The secret key and the service role key must **never** start with `NEXT_PUBLIC_` and must never
> be pasted into chat, GitHub or any file in the repo.

Add the same three to `.env.local` if you want to test on your own computer.

### D. Test before going live
1. Use the **test** keys. Pay with Paystack's test card `4084 0840 8408 4081`, any future expiry, CVV `408`.
2. Confirm the paywall unlocks, you can create a profile, and a second account can see it.
3. Swap to **live** keys when ready.

## 5. Changing the price
Edit one number in `lib/constants/dating.js`:

```js
export const DATING_FEE_NGN = 500;
```

## 6. Safety and moderation
- Age gate: must tick the 18+ confirmation, and the database rejects ages below 18.
- Every profile card has a **report** flag. Reports are stored in `dating_reports`. Review them in
  the Supabase table editor until an admin panel exists.
- Users can hide or delete their dating profile at any time.
- Matched users' MOUAU usernames are only revealed to each other, through the matches function.

## 7. Known limits and next steps
- Money handling: you are legally responsible for taxes and Paystack's fees (about 1.5% + ₦100 on
  most local cards), which come out of each ₦500.
- Photos are not auto-moderated. An admin review queue is the recommended next step.
- Renewal is manual (the user pays again each month). Auto-renewal would need Paystack subscriptions.
- Photo storage is public-by-link (random path per user), the same as marketplace images.
