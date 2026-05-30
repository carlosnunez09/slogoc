// ═══════════════════════════════════════════════════════════════════════════
// /api/discord-ping — admin Discord webhook utilities.
// ═══════════════════════════════════════════════════════════════════════════
//
// Two purposes:
//   1. "admin_visit" — silently notify Discord when the admin panel is opened.
//      Rate-limited to 1 per IP per 48 hours so casual revisits don't spam.
//      Useful for the artist as a "someone else is poking at /admin" canary.
//   2. "test" — fired from the Settings tab's "test webhook" button to
//      verify the DISCORD_WEBHOOK_URL secret is correctly configured.
//
// Both modes require the admin passcode — even the admin_visit ping, which
// means a random visitor opening /admin won't trigger Discord noise.

import { checkAdminPasscode } from './auth.js';

// Tiny helper for JSON responses with status codes.
const json = (data, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

/**
 * POST /api/discord-ping
 * Body: { type: "admin_visit" | "test" }
 *
 * admin_visit: rate-limited per IP (48h). Fires Discord embed with IP + timestamp.
 * test:        no rate limit. Fires a test embed. Returns { ok: true/false }.
 */
export async function onRequestPost({ request, env }) {
    try {
        const auth = await checkAdminPasscode(request, env);
        if (!auth.authorized) return auth.response;

        const { type } = await request.json();
        if (type !== 'admin_visit' && type !== 'test') {
            return json({ error: 'Invalid type' }, 400);
        }

        const webhookUrl = env.DISCORD_WEBHOOK_URL;

        if (type === 'admin_visit') {
            if (!webhookUrl) return new Response(null, { status: 204 });

            const ip = request.headers.get('cf-connecting-ip') || 'unknown';
            const kvKey = `discord-ping:${ip}`;
            const existing = await env.RATE_LIMITS.get(kvKey);
            if (existing) return new Response(null, { status: 204 });

            try {
                await fetch(webhookUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        embeds: [{
                            title: 'Admin panel opened',
                            color: 0x7c3aed,
                            fields: [{ name: 'IP', value: ip, inline: true }],
                            footer: { text: 'slogoc.com/admin' },
                            timestamp: new Date().toISOString(),
                        }]
                    }),
                });
            } catch (err) {
                console.error('[discord-ping] admin_visit webhook failed:', err);
            }

            await env.RATE_LIMITS.put(kvKey, '1', { expirationTtl: 172800 }); // 48 hours
            return new Response(null, { status: 204 });
        }

        // type === 'test'
        if (!webhookUrl) {
            return json({ ok: false, error: 'DISCORD_WEBHOOK_URL is not configured' });
        }

        try {
            const res = await fetch(webhookUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    embeds: [{
                        title: 'Discord webhook test ping',
                        color: 0x22c55e,
                        footer: { text: 'slogoc.com/admin — Settings test' },
                        timestamp: new Date().toISOString(),
                    }]
                }),
            });
            if (!res.ok) {
                const body = await res.text();
                return json({ ok: false, error: `Discord returned ${res.status}: ${body}` });
            }
            return json({ ok: true });
        } catch (err) {
            return json({ ok: false, error: err.message });
        }
    } catch (err) {
        console.error('[discord-ping] unexpected error:', err);
        return json({ error: 'Internal server error' }, 500);
    }
}
