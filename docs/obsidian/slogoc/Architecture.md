# Slogoc — architecture

## Stack

| Layer | Technology |
|-------|------------|
| Frontend | Vue 3 + Vite + Vue Router |
| Hosting | Cloudflare Pages |
| Backend | Cloudflare Pages Functions |
| Database | Cloudflare D1 (SQLite) |
| Object storage | Cloudflare R2 |
| Rate limiting | Cloudflare KV |
| Email | Resend API |
| Donations | Ko-fi webhook + D1 (`Donations` / `DonationGoals`) |

## Repository layout

| Path | Purpose |
|------|---------|
| `src/` | Vue SPA (public site + admin UI) |
| `functions/` | Pages Functions (`/api/*`, `sitemap.xml`, middleware) |
| `migrations/` | D1 schema snapshots, seeds, incremental SQL migrations |
| `docs/` | Planning markdown + **this vault** (`docs/obsidian/slogoc/`) |
| `public/` | Static assets copied at build time |
| `scripts/` | Node helpers (pull remote data, watermark, FFmpeg copy, etc.) |

## Frontend

Vue Router handles **top-level** routes. The main marketing site is a **single route** (`/`) whose inner navigation uses **URL hashes** (`#gallery`, `#commissions`, …) inside `MainLayout.vue` so the back stack stays usable without defining one route per tab.

### Routes

| Path | Component | Notes |
|------|-----------|--------|
| `/` | `MainLayout.vue` | Hash tabs: home, gallery, commissions, queue, contact, donors |
| `/admin` | `AdminDashboard.vue` | Lazy-loaded; largest surface area in the app |
| `/tos` | `TosPage.vue` | Terms of service |
| `/review` | `ReviewPage.vue` | `?token=` one-time review submission |

### Public tabs (`MainLayout.vue`)

| Hash / tab | Component | Role |
|------------|-------------|------|
| *(none)* | `HomeTab.vue` | Hero, blog feed, donation goal, recent work |
| `#gallery` | `GalleryTab.vue` | Searchable / tag-filtered art grid |
| `#commissions` | `CommissionsTab.vue` | Multi-step commission request + pricing + coupons |
| `#queue` | `QueueTab.vue` | Public pipeline queue + approved reviews |
| `#contact` | `ContactTab.vue` | Contact form |
| `#donors` | `DonorsTab.vue` | Donor recognition (backed by donations APIs) |

### Large / important components

- **`AdminDashboard.vue`** — Art CRUD, blog, commissions lifecycle, finished work, reviews, donations, coupons, trash, previews, settings-style tools (e.g. thumbnail regen, Discord webhook test).
- **`ArtModal.vue`** — Shared lightbox from tabs that emit `openModal`.
- **`ReviewPage.vue`** — Token validation UX + submit to `POST /api/reviews/submit`.

### Shared utilities

- `src/utils/pipelines.js` — Pipeline stages, labels, valid transitions for commission status UI.
- `src/composables/useHaptics.js` — Optional vibration on supported mobile browsers.

## Backend (Pages Functions)

Handlers receive `context` with `request`, `env` (bindings + secrets), and `next`. Bindings are configured in `wrangler.toml`.

### API surface (representative)

| Endpoint | File | Role |
|----------|------|------|
| `GET` / `PATCH` / `DELETE` `/api/art` | `functions/api/art.js` | Gallery list; admin metadata / delete |
| `POST` `/api/auth` | `functions/api/auth.js` | Passcode check helper used by the admin UI |
| `GET` / `POST` / `PATCH` / `DELETE` `/api/blog` | `functions/api/blog.js` | Blog posts + pinning |
| `GET` / `POST` / `PATCH` / `DELETE` `/api/commissions` | `functions/api/commissions.js` | Intake + lifecycle + emails + optional Discord new-commission embed |
| `POST` `/api/commissions/send-artwork` | `functions/api/commissions/send-artwork.js` | Admin: attach final file, upload to R2, email client, audit trail |
| `POST` `/api/contact` | `functions/api/contact.js` | Public contact form (honeypot + KV rate limit) |
| `GET` / `POST` / `PATCH` / `DELETE` `/api/coupons` | `functions/api/coupons.js` | Admin coupon CRUD |
| `POST` `/api/coupons/validate` | `functions/api/coupons/validate.js` | Public validation + KV throttle |
| `GET` / `POST` / `PATCH` / `DELETE` `/api/donations` | `functions/api/donations.js` | Public goal + donor-facing data; admin mutations |
| `POST` `/api/kofi-webhook` | `functions/api/kofi-webhook.js` | Ko-fi donation ingestion |
| `GET` `/api/queue` | `functions/api/queue.js` | Sanitized queue payload for `QueueTab` |
| `GET` / `PATCH` `/api/reviews` | `functions/api/reviews.js` | Public approved list; admin moderation |
| `POST` `/api/reviews/submit` | `functions/api/reviews/submit.js` | Token-based review create + token burn |
| `POST` `/api/upload` | `functions/api/upload.js` | Admin artwork upload to R2 + `Artworks` row |
| `POST` `/api/admin/thumbnails` | `functions/api/admin/thumbnails.js` | Admin: replace generated thumbnail blob in R2 + D1 |
| `POST` `/api/discord-ping` | `functions/api/discord-ping.js` | Admin-only: `admin_visit` (48h/IP KV) or `test` webhook ping |
| `GET` `/api/image/[filename]` | `functions/api/image/[filename].js` | Legacy single-segment image route |
| `GET` `/api/image/[[path]]` | `functions/api/image/[[path]].js` | Nested R2 keys (preferred for year/folder layout) |
| `GET` `/sitemap.xml` | `functions/sitemap.xml.js` | SEO sitemap |

**Internal module (not a route):** `functions/api/commission-id.js` exports gap-filling ID allocation for new commission rows (keeps visible IDs dense when rows are deleted).

### Global middleware

`functions/_middleware.js` — Redirects `*.pages.dev` traffic to the canonical domain policy (production alias vs preview subdomains); see source for exact rules.

## Data & integrations

### D1 (`DB`)

Core entities: `Artworks`, `BlogPosts`, `Commissions`, `Reviews`, `DonationGoals`, `Donations`, `Coupons`, `CouponRedemptions`. Column-level detail: [[Database Schema]].

### R2 (`MEDIA_BUCKET`)

- Gallery keys often look like `{year}/{timestamp}-{name}.webp`.
- Commission reference uploads live under `commissions/{id}/...`.

### KV (`RATE_LIMITS`)

| Key pattern | Purpose |
|-------------|---------|
| `ratelimit:<ip>` | Failed admin passcode attempts |
| `commission_ratelimit:<ip>` | Commission form abuse throttle |
| `contact_ratelimit:<ip>` | Contact form throttle |
| `review_ratelimit:<ip>` | Review submission throttle |
| `coupon_validate:<ip>` | Coupon validation abuse throttle |
| `discord-ping:<ip>` | 48h gate for “admin panel opened” Discord notifications |

### External services

- **Resend** — Transactional mail (receipts, status updates, review links, send-artwork attachments where applicable).
- **Ko-fi** — Webhook-verified donation events.
- **Discord** — Optional Incoming Webhook URL in `DISCORD_WEBHOOK_URL` for commission notifications + admin utilities (`discord-ping`). See [[Discord Webhook Alerts]].

## Commission pipeline model

Defined in `src/utils/pipelines.js`. Stages prefixed with `w_` are **waiting holds**: they remain in admin / queue logic but **do not** send client-facing progress emails.

```text
Lineart:     pending → accepted → sketching → w_sketch → lining → w_lining → finished
Flat color:  pending → accepted → sketching → w_sketch → coloring → w_coloring → finished
Full render: … → coloring → w_coloring → rendering → w_rendering → finished
```

## Security summary

- Admin mutating routes expect `x-admin-passcode` matching `ADMIN_PASSCODE` (see `functions/api/auth.js`).
- Review completion uses a **one-time** `review_token` on `Commissions`; successful submit sets it to `NULL`.
- Public forms use honeypot fields where implemented.
- User-controlled strings in HTML email paths should be escaped — verify when touching templates.

## Related

- [[Flowcharts/Data Flow & API Map]] — Diagram-first view of the same surface
- [[Commission System]] — Product-level lifecycle
- [[Development Commands]] — How to run API + UI locally
