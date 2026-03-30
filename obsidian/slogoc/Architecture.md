# Slogoc — Architecture

## Stack

| Layer          | Technology                 |
| -------------- | -------------------------- |
| Frontend       | Vue 3 + Vite               |
| Hosting        | Cloudflare Pages           |
| Backend        | Cloudflare Pages Functions |
| Database       | Cloudflare D1 (SQLite)     |
| Object Storage | Cloudflare R2              |
| Rate Limiting  | Cloudflare KV              |
| Email          | Resend API                 |

## Frontend (`src/`)

Single-page application. Root router mounts at `/`. Layout is a tabbed interface in `MainLayout.vue`.

### Routes

| Path | Component | Notes |
|---|---|---|
| `/` | `MainLayout.vue` | Tabs: Home, Gallery, Commissions, Queue, Contact |
| `/admin` | `AdminDashboard.vue` | Full commission/gallery/review management |
| `/tos` | `TosPage.vue` | Terms of Service |
| `/review` | `ReviewPage.vue` | Commission review via one-time token |

### Key Components

- **`AdminDashboard.vue`** (~108KB) — Manages commissions, gallery uploads, review approvals. Most complex component.
- **`CommissionsTab.vue`** (~44KB) — Public commission request form with field validation and pipeline context.
- **`QueueTab.vue`** — Public read-only view of active commissions.
- **`GalleryTab.vue`** — Artwork grid pulling from R2 via `/api/art`.

### Utils

- **`src/utils/pipelines.js`** — Defines the three commission pipelines (Lineart, Flat Color, Full Render) and stage metadata.
- **`src/composables/useHaptics.js`** — Haptic feedback composable for mobile interactions.

---

## Backend (`functions/api/`)

Each file exports an `onRequest` handler (or method-specific `onRequestGet`, `onRequestPost`, etc.). Cloudflare injects bindings via `context.env`.

### API Endpoints

| Endpoint | File | Purpose |
|---|---|---|
| `GET/PATCH/DELETE /api/art` | `art.js` | Artwork CRUD |
| `POST /api/auth` | `auth.js` | Admin passcode check |
| `GET/POST/PATCH /api/commissions` | `commissions.js` | Commission lifecycle |
| `POST /api/contact` | `contact.js` | Contact form |
| `GET /api/queue` | `queue.js` | Public queue view |
| `GET/PATCH /api/reviews` | `reviews.js` | Review management |
| `POST /api/reviews/submit` | `reviews/submit.js` | Token-based review submission |
| `POST /api/upload` | `upload.js` | R2 image upload |
| `GET /api/image/[[path]]` | `image/[[path]].js` | R2 image serving |
| `GET /sitemap.xml` | `sitemap.xml.js` | SEO sitemap |

---

## Storage

### D1 Database

**`Artworks`** — Gallery items with R2 filename, captions, and JSON tag array.

**`Commissions`** — Full commission record. Key fields:
- `status` — pipeline stage
- `deleted_at` — soft delete
- `review_token` — UUID for one-time review link
- `finished_at` — when marked finished

**`Reviews`** — Client feedback linked to commissions. Has `pending`/`approved` status.

**`BlogPosts`** — Rarely used. Title + content + timestamp.

### R2 Bucket (`slogoc-media`)

Images stored at `<year>/<filename>`. Served via `/api/image/[[path]]` with 1-year immutable cache headers and WebP fallback logic.

### KV (`RATE_LIMITS`)

| Key Pattern | TTL | Limit |
|---|---|---|
| `ratelimit:<ip>` | 15 min | 5 admin attempts |
| `contact_ratelimit:<ip>` | 1 hour | 5 submissions |
| `review_ratelimit:<ip>` | 1 hour | 3 submissions |

---

## Commission Pipeline

Defined in `src/utils/pipelines.js`. Three pipelines share the same pending/accepted/sketching/w_sketch prefix.

```
Lineart:      pending → accepted → sketching → w_sketch → lining → w_lining → finished
Flat Color:   pending → accepted → sketching → w_sketch → coloring → w_coloring → finished
Full Render:  pending → accepted → sketching → w_sketch → coloring → w_coloring → rendering → w_rendering → finished
```

`w_` prefixed stages are internal holds — no client email fired, not shown in public queue as "active work".

---

## Security

- **Admin auth** — `x-admin-passcode` header, checked in `auth.js`. KV-backed 5-attempt / 15-min IP lockout.
- **Review tokens** — UUID v4, one-time use, nulled after submission.
- **Input sanitization** — HTML-escaped in email bodies. Honeypot field on contact/commission forms.
- **Domain redirect** — `_middleware.js` redirects `*.slogoc.pages.dev` → `slogoc.com`.
