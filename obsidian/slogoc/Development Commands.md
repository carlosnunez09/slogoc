# Development Commands

## Running Locally

```bash
# Full stack (recommended) — runs Vite + Wrangler concurrently
npm run dev:local

# Frontend only (Vite on port 5173)
npm run dev

# Backend only (Wrangler proxies to Vite on 5173)
npm run dev:api
```

## Database

```bash
# Initialize local D1 schema
npm run dev:db:init

# Load seed data
npm run dev:db:seed

# Full reset (schema + seed)
npm run dev:db:reset

# Run raw SQL against local DB
wrangler d1 execute slogoc-db --local --command "SELECT * FROM Commissions;"

# Run SQL against production DB
wrangler d1 execute slogoc-db --command "SELECT * FROM Commissions;"
```

## Build & Deploy

```bash
# Production build (outputs to dist/)
npm run build

# Deploy via Cloudflare Pages (auto-deploy on push to main via GitHub Actions)
```

## Wrangler Utilities

```bash
# List R2 bucket contents
wrangler r2 object list slogoc-media

# Upload file to R2
wrangler r2 object put slogoc-media/2025/filename.webp --file ./local-file.webp

# View KV keys
wrangler kv key list --binding RATE_LIMITS
```

## Environment Variables

Local dev requires `.dev.vars` in project root:

```
ADMIN_PASSCODE=your-secret-here
RESEND_API_KEY=re_xxxxxxxxxxxxx
```

Cloudflare bindings (`DB`, `MEDIA_BUCKET`, `RATE_LIMITS`) are auto-injected by Wrangler in both local and production.
