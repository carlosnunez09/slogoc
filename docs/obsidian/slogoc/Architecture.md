# Slogoc - Architecture

## Stack

| Layer | Technology |
|---|---|
| Frontend | Vue 3 + Vite |
| Hosting | Cloudflare Pages |
| Backend | Cloudflare Pages Functions |
| Database | Cloudflare D1 (SQLite) |
| Object Storage | Cloudflare R2 |
| Rate Limiting | Cloudflare KV |
| Email Delivery | Resend API |
| Donations | Ko-fi webhook + D1 tracking |

## Repo Layout

| Path | Purpose |
|---|---|
| `src/` | Vue SPA, public pages, admin dashboard |
| `functions/` | Cloudflare Pages Functions API |
| `docs/` | Project docs and the canonical in-repo Obsidian vault on upstream |
| `migrations/` | SQL snapshots and migrations in the latest upstream layout |
| `public/` | Static assets copied directly at build time |

## Frontend

The app uses Vue Router for top-level routes, but the main public site is hash-tab driven inside `MainLayout.vue`.

### Routes

| Path | Component | Notes |
|---|---|---|
| `/` | `MainLayout.vue` | Public shell with hash tabs |
| `/admin` | `AdminDashboard.vue` | Dedicated admin route |
| `/tos` | `TosPage.vue` | Terms of service |
| `/review` | `ReviewPage.vue` | One-time review link entry point |

### Public Tabs Inside `MainLayout.vue`

- `home`
- `gallery`
- `commissions`
- `queue`
- `contact`
- `donors`
- internal `admin` hash support still exists for owner deep links, but the dedicated route is `/admin`

### Key Components

- `AdminDashboard.vue`: largest operational surface; art upload, blog, commissions, finished queue, reviews, donations, coupons, trash, preview, and planned settings.
- `CommissionsTab.vue`: multi-step commission request flow, price calculation, coupon validation, review step, reference image upload.
- `GalleryTab.vue`: searchable and tag-filtered gallery with infinite loading.
- `QueueTab.vue`: public commission queue plus approved review display for finished items.
- `HomeTab.vue`: donation goal widget, blog feed, and recent finished work.
- `ReviewPage.vue`: token-based review submission form with preview mode for admin email testing.

### Shared Utilities

- `src/utils/pipelines.js`: stage definitions, labels, and helper functions for pipeline-aware UI.
- `src/composables/useHaptics.js`: vibration wrapper for supported mobile browsers.

## Backend

Cloudflare injects runtime bindings via `context.env`. Most handlers use method-specific exports.

### API Surface

| Endpoint | Methods | File | Purpose |
|---|---|---|---|
| `/api/art` | `GET`, `PATCH`, `DELETE` | `functions/api/art.js` | Gallery reads and admin art maintenance |
| `/api/auth` | `POST` | `functions/api/auth.js` | Admin passcode verification helpers |
| `/api/blog` | `GET`, `POST`, `PATCH`, `DELETE` | `functions/api/blog.js` | Announcements and pinning |
| `/api/commissions` | `GET`, `POST`, `PATCH`, `DELETE` | `functions/api/commissions.js` | Commission intake and lifecycle |
| `/api/contact` | `POST` | `functions/api/contact.js` | Public contact form |
| `/api/coupons` | `GET`, `POST`, `PATCH`, `DELETE` | `functions/api/coupons.js` | Admin coupon management |
| `/api/coupons/validate` | `POST` | `functions/api/coupons/validate.js` | Public coupon validation |
| `/api/donations` | `GET`, `POST`, `PATCH`, `DELETE` | `functions/api/donations.js` | Public donation data plus admin goal management |
| `/api/kofi-webhook` | `POST` | `functions/api/kofi-webhook.js` | Ko-fi donation ingestion |
| `/api/queue` | `GET` | `functions/api/queue.js` | Public queue data |
| `/api/reviews` | `GET`, `PATCH` | `functions/api/reviews.js` | Public approved reviews and admin moderation |
| `/api/reviews/submit` | `POST` | `functions/api/reviews/submit.js` | One-time review submission |
| `/api/upload` | `POST` | `functions/api/upload.js` | Admin artwork upload |
| `/api/image/[filename]` | `GET` | `functions/api/image/[filename].js` | Direct image fetch path |
| `/api/image/[[path]]` | `GET` | `functions/api/image/[[path]].js` | Nested image path fetch |
| `/sitemap.xml` | `GET` | `functions/sitemap.xml.js` | SEO sitemap |

## Data and Integrations

### D1

Primary tables:

- `Artworks`
- `BlogPosts`
- `Commissions`
- `Reviews`
- `DonationGoals`
- `Donations`
- `Coupons`
- `CouponRedemptions`

### R2

- Gallery images and commission reference files
- public art commonly stored under year-based keys
- commission references stored under `commissions/{id}/...`

### KV (`RATE_LIMITS`)

Observed keys in current code:

- `ratelimit:<ip>` for admin passcode failures
- `commission_ratelimit:<ip>` for commission submissions
- `contact_ratelimit:<ip>` for contact form submissions
- `review_ratelimit:<ip>` for review submissions
- `coupon_validate:<ip>` for coupon validation attempts

### External Services

- Resend API for customer receipts, owner notifications, and status emails
- Ko-fi webhook for donation ingestion

## Pipeline Model

Defined in `src/utils/pipelines.js`.

```text
Lineart:     pending -> accepted -> sketching -> w_sketch -> lining -> w_lining -> finished
Flat Color:  pending -> accepted -> sketching -> w_sketch -> coloring -> w_coloring -> finished
Full Render: pending -> accepted -> sketching -> w_sketch -> coloring -> w_coloring -> rendering -> w_rendering -> finished
```

`w_` stages are internal waiting states. They are still visible in admin and queue logic, but they do not trigger client-facing progress emails.

## Security and Guardrails

- Admin actions use the `x-admin-passcode` header.
- Failed admin auth attempts are rate-limited in KV.
- Review links are one-time tokens stored on the commission row and cleared after use.
- Contact and commission forms both use honeypot fields.
- Email bodies escape user-supplied values before rendering HTML.
- `_middleware.js` handles canonical-host redirect behavior.
