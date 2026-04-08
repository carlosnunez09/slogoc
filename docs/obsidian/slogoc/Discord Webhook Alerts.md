# Discord Webhook Alerts — New Commission Notifications

Get an instant Discord alert whenever a visitor submits a new commission request.

> **What this uses:** Discord Incoming Webhooks (no bot token, no OAuth app required).
> A webhook URL is all you need — Discord posts the message as a bot-looking user in any channel you choose.

---

## How It Works

1. You create an Incoming Webhook inside a Discord channel.
2. Discord gives you a URL (e.g. `https://discord.com/api/webhooks/12345/abcde…`).
3. When a commission is submitted, `POST /api/commissions` fires a `fetch()` to that URL with an embed containing the commission details.
4. The alert appears in your Discord channel within seconds.

---

## Step 1 — Create the Discord Webhook

1. Open Discord and go to the **server + channel** where you want alerts (e.g. `#commissions`).
2. Click the channel name → **Edit Channel** (gear icon).
3. Go to **Integrations → Webhooks → New Webhook**.
4. Give it a name (e.g. `Slogoc Commissions`) and optionally a custom avatar.
5. Click **Copy Webhook URL** — save this, you'll need it in the next step.

---

## Step 2 — Add the Webhook URL as a Secret

### Cloudflare Pages (production)

1. Go to [Cloudflare Dashboard](https://dash.cloudflare.com) → **Pages** → `slogoc` → **Settings → Environment variables**.
2. Add a new variable:
   - **Variable name:** `DISCORD_WEBHOOK_URL`
   - **Value:** the URL you copied from Discord
3. Set scope to **Production** (and optionally **Preview** if you want alerts there too).
4. Click **Save** and **redeploy** (trigger a new deploy so the binding is available).

### Local dev (`.dev.vars`)

Add to your `.dev.vars` file (already git-ignored):

```
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/YOUR_ID/YOUR_TOKEN
```

---

## Step 3 — Wire It Into the Commission Handler

Open `functions/api/commissions.js` and find the `onRequestPost` handler. After the commission row is inserted into D1 and the confirmation emails are sent, add the Discord notify call.

### Helper function

Add this helper near the top of the file (after imports / before the handlers):

```js
/**
 * Fire a Discord webhook embed for a new commission submission.
 * Silently no-ops if DISCORD_WEBHOOK_URL is not configured.
 */
async function notifyDiscord(env, commission) {
  const url = env.DISCORD_WEBHOOK_URL;
  if (!url) return;

  const styleLabel = {
    lineart: 'Lineart',
    flat_color: 'Flat Color',
    full_render: 'Full Render',
  }[commission.style] ?? commission.style;

  const sizeLabel = {
    bust: 'Bust',
    halfbody: 'Half Body',
    fullbody: 'Full Body',
  }[commission.size] ?? commission.size;

  const bgLabel = {
    transparent: 'Transparent',
    flat_color: 'Flat Color',
    detailed: 'Detailed',
  }[commission.background] ?? commission.background;

  const embed = {
    title: 'New Commission Request',
    color: 0x7c3aed, // purple — change to any hex
    fields: [
      { name: 'Name',        value: commission.name,    inline: true  },
      { name: 'Platform',    value: commission.platform, inline: true  },
      { name: 'Email',       value: commission.email,   inline: false },
      { name: 'Style',       value: styleLabel,          inline: true  },
      { name: 'Size',        value: sizeLabel,           inline: true  },
      { name: 'Background',  value: bgLabel,             inline: true  },
      { name: 'Description', value: commission.description.slice(0, 1024) },
    ],
    footer: { text: 'slogoc.com commissions' },
    timestamp: new Date().toISOString(),
  };

  if (commission.coupon) {
    embed.fields.push({ name: 'Coupon', value: commission.coupon, inline: true });
  }

  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ embeds: [embed] }),
    });
  } catch (err) {
    // Non-fatal — commission is already saved, don't fail the request
    console.error('[discord-webhook] failed to notify:', err);
  }
}
```

### Call site in `onRequestPost`

Find the section in `onRequestPost` where the commission is inserted and emails are sent, then add one line after them:

```js
// After INSERT into Commissions and after sendEmail() calls:
await notifyDiscord(env, {
  name:        body.name,
  platform:    body.name_platform,
  email:       body.email,
  style:       body.commission_style,
  size:        body.commission_size,
  background:  body.commission_background,
  description: body.description,
  coupon:      body.coupon_code || null,
});
```

---

## What the Alert Looks Like

```
╔══════════════════════════════╗
║  New Commission Request       ║
╠══════════════╦═══════════════╣
║ Name         ║ Platform       ║
║ RavenArt     ║ Twitter/X      ║
╠══════════════╩═══════════════╣
║ Email                         ║
║ raven@example.com             ║
╠══════════════╦════════╦══════╣
║ Style        ║ Size   ║ BG   ║
║ Full Render  ║ Bust   ║ Flat ║
╠══════════════╩════════╩══════╣
║ Description                   ║
║ My fursona, ref attached…     ║
╚══════════════════════════════╝
  slogoc.com commissions · today at 3:42 PM
```

---

## Environment Variable Summary

| Variable | Where | Required? |
|---|---|---|
| `DISCORD_WEBHOOK_URL` | Cloudflare Pages → Environment variables | Optional (alerts silently disabled if absent) |
| `DISCORD_WEBHOOK_URL` | `.dev.vars` (local only) | Optional |

---

## Notes & Caveats

- **No bot app needed.** Incoming Webhooks are a built-in Discord server feature — you don't need a Discord Developer Portal application, bot token, or OAuth flow.
- **Non-fatal.** The `try/catch` in the helper means a Discord outage or a misconfigured URL will never break commission submissions.
- **Description truncation.** Discord embed field values cap at 1,024 characters. Long descriptions are sliced — the full text is always stored in D1.
- **Regenerating the URL.** If you ever need to rotate the webhook URL (e.g. it leaks), generate a new one in Discord and update the Cloudflare env var + `.dev.vars`. No code changes needed.
- **Multiple channels.** To send to more than one channel, add a second env var (e.g. `DISCORD_WEBHOOK_URL_2`) and call `notifyDiscord` twice with the second URL.

---

## Related

- [[Architecture]] — Environment bindings and function handlers
- [[Commission System]] — Full commission lifecycle and pipeline stages
- `functions/api/commissions.js` — Where the notify call lives
- `functions/api/kofi-webhook.js` — Example of an existing webhook integration (Ko-fi donations)
