# AGENTS.md

## Cursor Cloud specific instructions

### Overview

Slogoc is a Vue 3 SPA + Cloudflare Pages Functions app (artist portfolio & commission platform). All backend infrastructure (D1/SQLite, R2, KV) is emulated locally by `wrangler` — no Docker, Redis, or external databases needed.

### Running the dev environment

Standard commands are in `docs/CLAUDE.md` and `package.json` scripts. Key points:

- **`npm run dev:local`** starts both Vite (port 5173) and Wrangler (port 8788) concurrently. The wrangler dev server on port 8788 is the primary entry point — it proxies to Vite and serves the API.
- The `.dev.vars` file must exist at the repo root with at least `ADMIN_PASSCODE=<any-value>`. `RESEND_API_KEY` is optional (email sending fails silently without it).

### Database initialization gotcha

The `npm run dev:db:init` and `npm run dev:db:seed` scripts reference `local-schema.sql` and `seed.sql` at the repo root, but those files are actually in `migrations/`. Use the wrangler commands directly with the correct paths:

```bash
npx wrangler d1 execute slogoc-db --local --file=migrations/local-schema.sql
npx wrangler d1 execute slogoc-db --local --file=migrations/seed.sql
```

### Admin access

All admin API endpoints require the `x-admin-passcode` header matching the `ADMIN_PASSCODE` value in `.dev.vars`. The admin UI is at `/#admin`.

### Testing

There are no automated tests (`npm test` is a no-op). Validation is done via manual testing — use the wrangler dev server (port 8788) for end-to-end testing of both frontend and API.

### Build

`npm run build` produces a production bundle in `dist/`. This is a quick build (~1s) and can be used to verify no compilation errors.

### Node.js

The project uses Node.js 22 (LTS). Install via nvm: `nvm install 22 && nvm use 22`.
