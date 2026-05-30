// ═══════════════════════════════════════════════════════════════════════════
// /api/commissions/send-artwork — deliver the finished artwork to the client.
// ═══════════════════════════════════════════════════════════════════════════
//
// Called from the admin Commission Detail panel when the artist clicks
// "Send Final Artwork". This:
//   1. Uploads the file to R2 (so the admin can re-preview what was sent)
//   2. Emails the client with the file as a base64 attachment
//   3. Appends an `artwork_<timestamp>` entry to emails_sent for the audit trail
//
// The email is intentionally minimal (plain text body, no HTML) — the
// finished file IS the message. The body just says "hi <name>, attached".

import { checkAdminPasscode } from '../auth';

// URL-encode path segments only (preserve slashes).
function encodeR2Key(key) {
    return key.split('/').map(seg => encodeURIComponent(seg)).join('/');
}

// Convert an ArrayBuffer to a base64 string in chunks.
// Why chunked: String.fromCharCode(...bigArray) hits JS's argument-length
// limit and throws "Maximum call stack" on large files. 8KB chunks stay
// safely under that limit while still being fast.
function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const chunk = 8192;
    for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
}

/**
 * POST /api/commissions/send-artwork — Admin only
 *
 * Accepts multipart/form-data:
 *   commissionId  — integer
 *   artwork       — image file
 *
 * Uploads the file to R2 for admin preview, then sends it to the client
 * as a plain email with the image as an attachment (no HTML body).
 */
export async function onRequestPost({ request, env }) {
    try {
        const auth = await checkAdminPasscode(request, env);
        if (!auth.authorized) return auth.response;

        const formData = await request.formData();
        const commissionId = formData.get('commissionId');
        const file = formData.get('artwork');

        if (!commissionId) {
            return new Response(JSON.stringify({ error: 'commissionId is required' }), {
                status: 400, headers: { 'Content-Type': 'application/json' }
            });
        }
        if (!file || typeof file === 'string') {
            return new Response(JSON.stringify({ error: 'artwork file is required' }), {
                status: 400, headers: { 'Content-Type': 'application/json' }
            });
        }

        // ── Fetch commission ──────────────────────────────────────────────────
        const commission = await env.DB.prepare(
            'SELECT * FROM Commissions WHERE id = ? AND deleted_at IS NULL'
        ).bind(commissionId).first();

        if (!commission) {
            return new Response(JSON.stringify({ error: 'Commission not found' }), {
                status: 404, headers: { 'Content-Type': 'application/json' }
            });
        }

        // ── Upload file to R2 (for admin preview record) ──────────────────────
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const r2Key = `commissions/${commissionId}/delivery/${Date.now()}-${safeName}`;
        const arrayBuffer = await file.arrayBuffer();

        await env.MEDIA_BUCKET.put(r2Key, arrayBuffer, {
            httpMetadata: { contentType: file.type || 'application/octet-stream' }
        });

        const artworkUrl = `https://slogoc.com/api/image/${encodeR2Key(r2Key)}`;

        // ── Send email as plain text + attachment ─────────────────────────────
        if (!env.RESEND_API_KEY) {
            console.log('RESEND_API_KEY not set — skipping email send.');
        } else {
            const threadId = `<commission-${commissionId}@slogoc.com>`;
            const base64Content = arrayBufferToBase64(arrayBuffer);

            const res = await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${env.RESEND_API_KEY}`
                },
                body: JSON.stringify({
                    from: 'Slogoc Commissions <commissions@slogoc.com>',
                    to: [commission.email],
                    reply_to: 'slogoc@slogoc.com',
                    subject: `Slogoc : Commission #${commissionId} - Final Image`,
                    text: `Hi ${commission.name},\n\nYour final artwork is attached.`,
                    attachments: [
                        {
                            filename: file.name,
                            content:  base64Content,
                        }
                    ],
                })
            });

            if (!res.ok) {
                const errText = await res.text();
                console.error(`Resend artwork email failed [${res.status}]:`, errText);
                return new Response(JSON.stringify({ error: `Email send failed: ${errText}` }), {
                    status: 502, headers: { 'Content-Type': 'application/json' }
                });
            }
        }

        // ── Append to emails_sent ─────────────────────────────────────────────
        const emailsSent = JSON.parse(commission.emails_sent || '[]');
        emailsSent.push({
            key:        `artwork_${Date.now()}`,
            sentAt:     new Date().toISOString(),
            artworkUrl,
            r2Key,
            filename:   file.name,
        });

        await env.DB.prepare(
            `UPDATE Commissions SET emails_sent = ?, updated_at = datetime('now') WHERE id = ?`
        ).bind(JSON.stringify(emailsSent), commissionId).run();

        return new Response(JSON.stringify({ success: true }), {
            status: 200, headers: { 'Content-Type': 'application/json' }
        });

    } catch (error) {
        console.error('[send-artwork]', error);
        return new Response(JSON.stringify({ error: error.message }), {
            status: 500, headers: { 'Content-Type': 'application/json' }
        });
    }
}
