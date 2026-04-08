# Development Commands

## NPM Scripts

From `package.json`:

```bash
# Frontend only
npm run dev

# Cloudflare Pages Functions proxy for the frontend dev server
npm run dev:api

# Recommended local full stack: Vite + Wrangler together
npm run dev:local

# Local D1 setup
npm run dev:db:init
npm run dev:db:seed
npm run dev:db:reset

# Utility scripts
npm run pull:remote
npm run gen:watermark

# Production bundle / local preview
npm run build
npm run preview
```

## Local Database Workflow

```bash
# Initialize the local D1 schema snapshot
npm run dev:db:init

# Seed it
npm run dev:db:seed

# Reset both
npm run dev:db:reset

# Query local D1 directly
wrangler d1 execute slogoc-db --local --command "SELECT * FROM Commissions;"
```

## Production / Shared DB Utilities

```bash
# Query the remote D1 database
wrangler d1 execute slogoc-db --command "SELECT * FROM Commissions;"

# Apply a migration file
wrangler d1 execute slogoc-db --file migrations/relax-review-ratings.sql
```

If the target DB predates coupons or Ko-fi support, also check the supplemental migration files before assuming the schema is current.

## R2 and KV Utilities

```bash
# List media objects
wrangler r2 object list slogoc-media

# Upload a specific object
wrangler r2 object put slogoc-media/2025/filename.webp --file ./local-file.webp

# Inspect rate-limit keys
wrangler kv key list --binding RATE_LIMITS
```

## Current Runtime Expectations

Do not copy secrets into notes. Keep `.dev.vars` local only.

The current code expects environment variables such as:

```bash
ADMIN_PASSCODE=...
RESEND_API_KEY=...
KOFI_VERIFICATION_TOKEN=...
```

Cloudflare bindings injected by Wrangler / Pages:

```bash
DB
MEDIA_BUCKET
RATE_LIMITS
```

## Important Corrections

- The current code sends mail through Resend, not MailChannels.
- Latest upstream is moving SQL files into `migrations/` and the Obsidian vault into `docs/obsidian/slogoc/`.
- If you are validating "latest repo state", fetch `origin/main` first before trusting local snapshots.
