# Development commands

## npm scripts

From `package.json` (authoritative list):

```bash
# Frontend only (Vite dev server, default port 5173)
npm run dev

# Pages Functions dev server proxying the Vite port (API without full stack helper)
npm run dev:api

# Recommended: Vite + Wrangler together (see concurrently labels in package.json)
npm run dev:local

# Local D1 — paths live under migrations/
npm run dev:db:init    # migrations/local-schema.sql
npm run dev:db:seed  # migrations/seed.sql
npm run dev:db:reset # init then seed

# Utilities
npm run pull:remote      # scripts/pull-remote-data.mjs
npm run gen:watermark    # scripts/generate-watermark-png.js
npm run copy:ffmpeg      # copy FFmpeg WASM core into place (also prebuild/postinstall)

# R2 — upload FFmpeg wasm for in-browser transcoding (local or remote bucket)
npm run r2:upload-ffmpeg:local
npm run r2:upload-ffmpeg:remote

# Production bundle
npm run build
npm run preview

# Tests
npm run test
npm run test:watch
```

## Local secrets (`.dev.vars`)

Keep this file **git-ignored**. Do not paste real values into Obsidian.

Typical keys (exact set depends on what you are exercising):

| Variable | When needed |
|----------|-------------|
| `ADMIN_PASSCODE` | Any admin API route or `/admin` UI against local Functions |
| `RESEND_API_KEY` | Sending mail locally |
| `KOFI_VERIFICATION_TOKEN` | Exercising Ko-fi webhook signature checks |
| `DISCORD_WEBHOOK_URL` | Commission Discord embeds + `/api/discord-ping` tests |

Cloudflare Pages **production** sets the same names in the dashboard; bindings (`DB`, `MEDIA_BUCKET`, `RATE_LIMITS`) come from `wrangler.toml`.

## Wrangler snippets

```bash
# One-off SQL against local D1
wrangler d1 execute slogoc-db --local --command "SELECT COUNT(*) FROM Commissions;"

# Same against production D1 (requires auth; double-check before mutating)
wrangler d1 execute slogoc-db --command "SELECT COUNT(*) FROM Commissions;"

# Apply a migration file to remote D1 (example)
wrangler d1 execute slogoc-db --file=migrations/relax-review-ratings.sql
```

```bash
# R2 object listing (remote)
wrangler r2 object list slogoc-media

# KV keys for the rate-limit namespace (shape varies by prefix)
wrangler kv key list --binding RATE_LIMITS
```

## Schema source of truth

1. **`migrations/local-schema.sql`** — baseline for fresh local DB (`npm run dev:db:init`).
2. **`migrations/seed.sql`** — optional demo rows (`npm run dev:db:seed`).
3. **Incremental files** in `migrations/*.sql` — production drift; apply in order when bringing an old DB forward.

If a column is missing locally, compare `local-schema.sql` with the incremental migrations and re-init or run the missing migration.

## See also

- [[Architecture]] — bindings overview
- [[Database Schema]] — table reference
- [[Related repository docs]] — `docs/commands.md` for stray one-liners (verify before run)
