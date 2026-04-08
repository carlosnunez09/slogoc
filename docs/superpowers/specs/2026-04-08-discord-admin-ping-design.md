# Discord Admin Ping — Design Spec

**Date:** 2026-04-08

## Overview

Two related Discord webhook features for the admin panel:

1. **Auto-ping on admin panel open** — fires a Discord notification whenever the admin panel is loaded, rate-limited per IP (once per 48 hours) to avoid spam.
2. **Manual test button in Settings** — a "Ping Discord Bot" button in the Settings tab that fires an on-demand test ping to verify the webhook is still working.

## Architecture

### New Cloudflare Pages Function: `functions/api/discord-ping.js`

Single `POST` endpoint handling both use cases via a `type` field in the request body.

- **Auth:** Requires `x-admin-passcode` header (same pattern as all other admin endpoints via `checkAdminPasscode` from `functions/api/auth.js`)
- **Body:** `{ type: "admin_visit" | "test" }`
- **IP detection:** `cf-connecting-ip` header (same as commissions.js)

#### `admin_visit` flow
1. Read IP from `cf-connecting-ip`
2. Check KV key `discord-ping:<ip>` in the existing `RATE_LIMITS` namespace
3. If key exists → return `204 No Content` silently (already pinged recently)
4. If key absent → send Discord embed, then write KV key with 48-hour TTL (172800 seconds)
5. Discord embed content: title "Admin panel opened", field for IP, timestamp

#### `test` flow
1. No rate limit check
2. Send Discord embed immediately
3. Return `200` with `{ ok: true }` on success or `{ ok: false, error: "..." }` on failure
4. Discord embed content: title "Discord webhook test ping", timestamp

### `AdminDashboard.vue` changes

**Auto-ping on mount:**
- In `onMounted`, fire-and-forget `POST /api/discord-ping` with `type: "admin_visit"`
- No UI feedback — silent success or silent failure

**Settings tab — new "Discord" section:**
- New `<section class="settings-section">` with title "Discord"
- One `settings-row` with label "Ping Discord Bot" and description "Send a test ping to verify the Discord webhook is configured and working."
- Right side: a button (not a `settings-badge planned`) that triggers the test ping
- Button states: idle ("Ping"), loading ("Pinging…"), success ("Sent!"), error ("Failed")
- State resets back to idle after 3 seconds

## Data Flow

```
Admin panel loads
  → onMounted fires POST /api/discord-ping { type: "admin_visit" }
    → Worker checks RATE_LIMITS KV for discord-ping:<ip>
      → if exists: 204, done
      → if absent: POST to DISCORD_WEBHOOK_URL, set KV key (48h TTL), 200

User clicks "Ping Discord Bot" button
  → POST /api/discord-ping { type: "test" }
    → Worker POSTs to DISCORD_WEBHOOK_URL
    → Returns { ok: true } or { ok: false, error }
  → Button shows "Sent!" or "Failed" for 3s, then resets
```

## Error Handling

- If `DISCORD_WEBHOOK_URL` is not set, the worker returns `200 { ok: false, error: "Webhook not configured" }` for test pings and silently no-ops for admin_visit pings
- Network failures to Discord are caught and surfaced as `{ ok: false }` for test, silent for admin_visit
- KV failures fall through gracefully (ping fires, no rate limit applied)

## KV Key Schema

- Key: `discord-ping:<ip-address>`
- Value: `"1"` (presence-only, value unused)
- TTL: 172800 seconds (48 hours)
- Namespace: existing `RATE_LIMITS` binding

## No Schema Changes

No D1 migrations needed. Uses existing KV namespace.
