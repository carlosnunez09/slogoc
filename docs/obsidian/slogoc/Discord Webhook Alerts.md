# Discord webhook alerts

Optional **Discord Incoming Webhooks** integrate in three places:

1. **New commission** — `functions/api/commissions.js` calls `notifyDiscord(...)` after a successful insert + mail send. If `DISCORD_WEBHOOK_URL` is unset, this is a no-op.
2. **Admin canary + test ping** — `POST /api/discord-ping` (`functions/api/discord-ping.js`) with JSON body `{ "type": "admin_visit" | "test" }`. Requires `x-admin-passcode`.  
   - `admin_visit` — at most once per IP per **48h** (KV key `discord-ping:<ip>`). Silent 204 if webhook missing.  
   - `test` — sends a green “webhook test” embed; returns JSON `{ ok: true }` or an error payload if Discord rejects the request / URL missing.

No Discord **bot token** or OAuth app is required — only a channel webhook URL.

## Configure the secret

### Cloudflare Pages (production)

1. Dashboard → **Pages** → project → **Settings → Environment variables**.
2. Add **`DISCORD_WEBHOOK_URL`** = the webhook URL from Discord.
3. Redeploy so Functions pick up the change.

### Local (`.dev.vars`)

```bash
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/<id>/<token>
```

Never commit this file.

## Commission embed behaviour

Implementation lives in **`notifyDiscord`** near the bottom of `functions/api/commissions.js`. It builds a rich embed (title, colour, fields for client, style/size/background labels, truncated description, coupon/discount lines, reference image count, commission id).

If you change field names in the form, update both the helper **and** any admin tooling that assumes the embed shape.

## Troubleshooting

| Symptom | Check |
|---------|--------|
| No commission alerts | Env var missing in the Pages project / typo; check Function logs for `[discord-webhook]` |
| 401 on `/api/discord-ping` | Passcode header wrong or missing |
| Test ping returns ok but no message | Wrong channel / webhook deleted — regenerate URL in Discord |
| Spammy admin_visit pings | Should be KV-gated; verify `RATE_LIMITS` binding in `wrangler.toml` |

## Rotating a leaked URL

Create a new webhook in Discord, update Cloudflare + `.dev.vars`, redeploy. No code change.

## Related

- [[Architecture]] — full API list
- [[Commission System]] — when the embed fires
- `docs/superpowers/specs/2026-04-08-discord-admin-ping-design.md` — original design notes (may predate code tweaks)
