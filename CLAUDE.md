# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Slogoc is a digital artist portfolio and commission management platform at slogoc.com. It is a Vue 3 SPA served via Cloudflare Pages, with a serverless backend built on Cloudflare Pages Functions.

## Development Commands

```bash
# Full local dev (frontend + backend API together)
npm run dev:local

# Frontend only
npm run dev

# Backend only (proxies to Vite on port 5173)
npm run dev:api

# Initialize local D1 database
npm run dev:db:init

# Seed local database with sample data
npm run dev:db:seed

# Reset database (init + seed)
npm run dev:db:reset

# Production build
npm run build
```

Local dev requires a `.dev.vars` file with `ADMIN_PASSCODE` and `RESEND_API_KEY`.

## Architecture

**Frontend** (`src/`) — Vue 3 SPA with vue-router. Routes:
- `/` → `MainLayout.vue` (tabbed UI: Home, Gallery, Commissions, Queue, Contact)
- `/admin` → `AdminDashboard.vue`
- `/tos` → `TosPage.vue`
- `/review` → `ReviewPage.vue` (accessed via token link sent on commission completion)

**Backend** (`functions/api/`) — Cloudflare Pages Functions. Each file is a route handler exporting `onRequest` (or method-specific variants like `onRequestGet`).

**Storage:**
- `DB` (D1) — SQLite database: `Artworks`, `BlogPosts`, `Commissions`, `Reviews` tables
- `MEDIA_BUCKET` (R2) — Artwork images at `<year>/<filename>` paths, served through `/api/image/[[path]]`
- `RATE_LIMITS` (KV) — IP-based rate limiting for admin auth, contact form, and review submissions

## Commission Pipeline

Commission statuses flow through one of three art pipelines defined in `src/utils/pipelines.js`:
- **Lineart:** pending → accepted → sketching → w_sketch → lining → w_lining → finished
- **Flat Color:** pending → accepted → sketching → w_sketch → coloring → w_coloring → finished
- **Full Render:** ... → coloring → w_coloring → rendering → w_rendering → finished

Stages prefixed with `w_` are internal "waiting" holds — they don't trigger client notifications. The pipeline module maps statuses to display labels and determines valid next stages.

## Admin Authentication

All admin operations require an `x-admin-passcode` header. Failed attempts are tracked in KV (`ratelimit:<ip>`) with a 5-attempt / 15-minute lockout. The check is centralized in `functions/api/auth.js` and reused across all admin-protected endpoints.

## Review Token System

When a commission reaches `finished` status, a UUID v4 `review_token` is stored on the commission row and a link is emailed to the client. `POST /api/reviews/submit?token=<uuid>` validates the token, creates the review as `pending`, then nulls the token (one-time use). Reviews are approved/rejected by the admin via `PATCH /api/reviews`.

## Key Bindings in Cloudflare Functions

All function handlers access bindings via `context.env`:
```js
const { DB, MEDIA_BUCKET, RATE_LIMITS } = context.env;
```

## Database Schema Notes

- `Commissions.tags` and `Artworks.tags` are stored as JSON strings (not native JSON columns)
- `Commissions.deleted_at` is a soft-delete timestamp; use `WHERE deleted_at IS NULL` for active records
- `Commissions.updated_at` is maintained by a SQL trigger, not application code
- `Reviews` has a hard FK to `Commissions` with `ON DELETE CASCADE`

## Email

Transactional email uses the Resend API (`RESEND_API_KEY`). The `mimetext` package is used to construct MIME messages. Email is sent from `functions/api/commissions.js` on status changes and from `functions/api/reviews/submit.js` on review receipt.
