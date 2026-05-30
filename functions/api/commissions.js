// ═══════════════════════════════════════════════════════════════════════════
// /api/commissions — the heart of the booking system.
// ═══════════════════════════════════════════════════════════════════════════
//
// POST   /api/commissions       → public submit (rate-limited, honeypot-protected)
// GET    /api/commissions       → admin list (?trash=true returns soft-deleted)
// PATCH  /api/commissions?id=N  → admin update (status, notes, restore from trash)
// DELETE /api/commissions?id=N  → admin soft-delete (only for completed/declined/finished)
//
// On status transitions to certain stages we also:
//   - email the client (subject + message looked up by status)
//   - mint a single-use review_token when status reaches 'finished'
//   - record an "emails_sent" entry so the admin's preview UI knows what was sent
//
// /// SUGGESTION: this file is ~880 lines because it bundles validation,
// /// DB access, email templating, AND Discord webhook posting. Worth splitting:
// ///   - sendCommissionReceipt() + sendStatusUpdate()  → email-templates.js (shared with frontend)
// ///   - notifyDiscord()                                → discord.js
// /// Same for the inline HTML templates.

import { checkAdminPasscode } from './auth';
import { findNextCommissionIdD1 } from './commission-id.js';

// ─── Pricing Map ────────────────────────────────────────────────────────────
/// SUGGESTION: this PRICING map is defined but never referenced anywhere
/// in this file. Dead code — safe to delete (the actual prices live in the
/// frontend's pricingMatrix in CommissionsTab.vue).
const PRICING = {
    headshot: '$25',
    halfbody: '$40',
    fullbody: '$60',
    reference_sheet: '$80',
    other: 'Custom'
};

const TYPE_LABELS = {
    headshot: 'Headshot / Bust',
    halfbody: 'Half Body',
    fullbody: 'Full Body',
    reference_sheet: 'Reference Sheet',
    other: 'Other'
};

/** Escape user-supplied strings before embedding them in HTML email bodies.
 *  Inputs like name/email/description are concatenated into the email HTML
 *  template, so anything containing <, >, &, ", ' needs to be encoded to
 *  prevent (a) broken rendering and (b) HTML injection in the receipt email.
 */
function escHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/**
 * Send emails via MailChannels API.
 * - Receipt to the customer (from commissions@slogoc.com)
 * - Notification to the owner
 * Fails silently if resend is not configured.
 */
async function sendEmails(env, { name, name_platform, email, commission_type, description, price, commissionId, discord, gallery_agreed, originalPrice, discountApplied }) {
    try {
        if (!env.RESEND_API_KEY) {
            console.log('RESEND_API_KEY not set — skipping email.');
            return;
        }

        const typeLabel = TYPE_LABELS[commission_type] || commission_type;
        const descPreview = description.length > 200 ? description.substring(0, 200) + '…' : description;
        const fromEmail = 'commissions@slogoc.com';
        const ownerEmail = 'slogoc@slogoc.com';

        // Safe (HTML-escaped) versions of all user-supplied fields
        const safeName = escHtml(name);
        const safePlatform = name_platform ? escHtml(name_platform) : null;
        const safeEmail = escHtml(email);
        const safeDiscord = discord ? escHtml(discord) : null;
        const safeDescPreview = escHtml(descPreview);
        const safeDescription = escHtml(description);

        // ── Get pending commission count + total art count ───────────────────
        // These two numbers are surfaced in the owner-notification email
        // as a "📋 N pending · 🖼 N artworks" banner. The COUNT(*) lookups
        // are cheap but the round-trips are not.
        /// SUGGESTION: two sequential `await` calls = two D1 round-trips.
        /// Use env.DB.batch([stmt1, stmt2]) to fetch both in one call.
        let pendingCount = '?';
        let artCount = '?';
        try {
            const countResult = await env.DB.prepare(
                `SELECT COUNT(*) as count FROM Commissions WHERE status = 'pending'`
            ).first();
            pendingCount = countResult?.count ?? '?';
        } catch (err) {
            console.error('Failed to get pending count:', err.message);
        }
        try {
            const artResult = await env.DB.prepare(
                `SELECT COUNT(*) as count FROM Artworks`
            ).first();
            artCount = artResult?.count ?? '?';
        } catch (err) {
            console.error('Failed to get art count:', err.message);
        }

        const headers = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${env.RESEND_API_KEY}`
        };

        // ── Receipt to customer ───────────────────────────────────────────────
        const customerRes = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers,
            body: JSON.stringify({
                from: `Slogoc Commissions <${fromEmail}>`,
                to: [email],
                reply_to: ownerEmail,
                subject: `Commission Request Received — #${commissionId}`,
                headers: {
                    'Message-ID': `<commission-${commissionId}@slogoc.com>`
                },
                html: `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#1a1a1a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:2rem;">
    <div style="background:#2a2a2a;border:1px solid #444;border-radius:12px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#3a3a6a,#2a2a4a);padding:1.5rem 2rem;text-align:center;">
        <h1 style="color:#fff;margin:0;font-size:1.3rem;">Commission Request Received</h1>
        <p style="color:#aaaaff;margin:0.5rem 0 0;font-size:0.9rem;">Reference #${commissionId}</p>
      </div>
      <div style="padding:1.5rem 2rem;color:#ccc;">
        <p style="margin:0 0 1rem;">Hi <strong style="color:#fff;">${safeName}</strong>,</p>
        <p style="margin:0 0 1.5rem;">Thank you for your commission request! Here's a summary:</p>
        <table style="width:100%;border-collapse:collapse;">
          <tr><td colspan="2" style="padding:0.5rem 0;">
            <div style="color:#888;margin-bottom:0.3rem;">Username</div>
            <div style="color:#fff;">${safeName}${safePlatform ? ` <span style="color:#888;font-size:0.85em;">(${safePlatform})</span>` : ''}</div>
          </td></tr>
          <tr><td colspan="2" style="padding:0.5rem 0;">
            <div style="color:#888;margin-bottom:0.3rem;">Type</div>
            <div style="color:#fff;">${typeLabel}</div>
          </td></tr>
          <tr><td colspan="2" style="padding:0.5rem 0;">
            <div style="color:#888;margin-bottom:0.3rem;">Price</div>
            ${discountApplied ? `
            <div style="color:#888;text-decoration:line-through;font-size:0.9em;">${escHtml(originalPrice)}</div>
            <div style="color:#5ddd5d;font-weight:bold;">${escHtml(price)} <span style="color:#aaffaa;font-size:0.85em;">(${escHtml(discountApplied)})</span></div>
            ` : `<div style="color:#aaaaff;font-weight:bold;">${escHtml(price)}</div>`}
          </td></tr>
          <tr><td colspan="2" style="padding:0.5rem 0;">
            <div style="color:#888;margin-bottom:0.3rem;">Description</div>
            <div style="color:#ddd;">${safeDescPreview}</div>
          </td></tr>
        </table>
        <div style="margin-top:1.5rem;padding-top:1rem;border-top:1px solid #444;">
            <p style="color:#aaa;font-size:0.85rem;margin:0 0 0.6rem;">I'll review your request and get back to you soon.</p>
            <p style="color:#aaaaff;font-size:0.85rem;margin:0;background:#1a1a3a;border:1px solid #3a3a6a;border-radius:6px;padding:0.6rem 0.8rem;">
              💬 <strong style="color:#fff;">You can reply to this email</strong> — any questions/additions/cancellations etc. will come straight to me!
            </p>
        </div>
      </div>
    </div>
    <p style="text-align:center;color:#666;font-size:0.75rem;margin-top:1rem;">Slogoc Commissions</p>
  </div>
</body></html>`
            })
        });

        if (!customerRes.ok) {
            const errText = await customerRes.text();
            console.error(`Resend customer email failed [${customerRes.status}]:`, errText);
        } else {
            console.log(`Resend: receipt sent to ${email}`);
        }

        // ── Notification to owner ─────────────────────────────────────────────
        const ownerRes = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers,
            body: JSON.stringify({
                from: `Slogoc Commissions <${fromEmail}>`,
                to: [ownerEmail],
                //cc: ['Slogoc@Slogoc.com'],
                reply_to: email,
                subject: `🔔 ${pendingCount} Pending — New Commission #${commissionId} from ${name}`,
                html: `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#1a1a1a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:2rem;">

    <!-- Stats Banner -->
    <div style="background:#3a2a00;border:1px solid #665500;border-radius:10px;padding:1rem 1.5rem;margin-bottom:1rem;text-align:center;">
      <p style="margin:0;color:#ffcc44;font-size:1.1rem;font-weight:bold;">
        📋 <span style="font-size:1.4rem;">${pendingCount}</span> pending commission${pendingCount === 1 ? '' : 's'}
        &nbsp;·&nbsp;
        🖼️ <span style="font-size:1.4rem;">${artCount}</span> artwork${artCount === 1 ? '' : 's'} in gallery
      </p>
    </div>

    <!-- Do-not-reply disclaimer -->
    <div style="background:#2a1a1a;border:1px solid #5a3030;border-radius:8px;padding:0.7rem 1rem;margin-bottom:1.5rem;text-align:center;">
      <p style="margin:0;color:#ff8888;font-size:0.8rem;">
        ⚠️ <strong>Do not reply to this automated notification.</strong> To contact the customer, use the Reply button — it is addressed directly to them.
      </p>
    </div>

    <!-- New Commission Card -->
    <div style="background:#2a2a2a;border:1px solid #444;border-radius:12px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#4a2a2a,#3a1a1a);padding:1.5rem 2rem;text-align:center;">
        <h1 style="color:#fff;margin:0;font-size:1.3rem;">New Commission Request</h1>
        <p style="color:#ffaaaa;margin:0.5rem 0 0;font-size:0.9rem;">Reference #${commissionId}</p>
      </div>
      <div style="padding:1.5rem 2rem;color:#ccc;">
        <table style="width:100%;border-collapse:collapse;">
          <tr><td colspan="2" style="padding:0.4rem 0;">
            <div style="color:#888;margin-bottom:0.3rem;">Username</div>
            <div style="color:#fff;">${safeName}${safePlatform ? ` <span style="color:#888;font-size:0.85em;">(${safePlatform})</span>` : ''}</div>
          </td></tr>
          <tr><td colspan="2" style="padding:0.4rem 0;">
            <div style="color:#888;margin-bottom:0.3rem;">Reply-to</div>
            <div style="color:#aaaaff;">${safeEmail}</div>
          </td></tr>
          <tr><td colspan="2" style="padding:0.4rem 0;">
            <div style="color:#888;margin-bottom:0.3rem;">Type</div>
            <div style="color:#fff;">${typeLabel}</div>
          </td></tr>
          <tr><td colspan="2" style="padding:0.4rem 0;">
            <div style="color:#888;margin-bottom:0.3rem;">Price</div>
            ${discountApplied ? `
            <div style="color:#888;text-decoration:line-through;font-size:0.9em;">${escHtml(originalPrice)}</div>
            <div style="color:#5ddd5d;font-weight:bold;">${escHtml(price)} <span style="color:#aaffaa;font-size:0.85em;">(${escHtml(discountApplied)})</span></div>
            ` : `<div style="color:#aaaaff;font-weight:bold;">${escHtml(price)}</div>`}
          </td></tr>
          <tr><td colspan="2" style="padding:0.4rem 0;">
            <div style="color:#888;margin-bottom:0.3rem;">Gallery Consent</div>
            <div style="font-weight:bold;color:${gallery_agreed === 'yes' ? '#5ddd5d' : '#ff8888'};">${gallery_agreed === 'yes' ? '✅ Agreed' : '❌ Declined'}</div>
          </td></tr>
          <tr><td colspan="2" style="padding:0.4rem 0;">
            <div style="color:#888;margin-bottom:0.3rem;">Description</div>
            <div style="color:#ddd;">${safeDescription}</div>
          </td></tr>
        </table>
        <div style="margin-top:1.5rem;text-align:center;">
          <a href="https://slogoc.com/#admin" style="background:#aaaaff;color:#111;padding:0.7rem 1.5rem;border-radius:6px;text-decoration:none;font-weight:bold;">View in Admin Dashboard</a>
        </div>
      </div>
    </div>

  </div>
</body></html>`
            })
        });

        if (!ownerRes.ok) {
            const errText = await ownerRes.text();
            console.error(`Resend owner email failed [${ownerRes.status}]:`, errText);
        } else {
            console.log(`Resend: owner notification sent to ${ownerEmail}`);
        }

    } catch (err) {
        console.error('Failed to send emails:', err.message);
    }
}

// Waiting stages (w_*) are intentionally absent — no email fires for them.
// /// SUGGESTION: these two maps (STATUS_SUBJECT / STATUS_MESSAGE) are
// /// duplicated in AdminDashboard.vue (twice — SENT_EMAIL_SUBJECT/MESSAGE
// /// and STATUS_SUBJECT_PREVIEW/STATUS_MESSAGE_PREVIEW). Three copies of the
// /// same data. Extract to a single src/utils/email-templates.js module
// /// imported by all three call sites.
const STATUS_SUBJECT = {
    accepted:    'Your commission has been accepted!',
    sketching:   'Work has started on your commission!',
    lining:      'Your commission has moved to the lining phase!',
    coloring:    'Your commission has moved to the clean up phase!',
    rendering:   'Your commission is in the rendering phase!',
    finished:    'Your commission is complete!',
    declined:    'An update on your commission request',
    // legacy
    in_progress: 'Work has started on your commission!',
    completed:   'Your commission is complete!',
};

const STATUS_MESSAGE = {
    accepted:    'Great news — your commission request has been <strong style="color:#5ddd5d;">accepted</strong>! I\'ll be in touch as work progresses.',
    sketching:   'Work has officially <strong style="color:#6699ff;">started</strong> on your commission — it\'s now in the sketching phase!',
    lining:      'Your commission has moved to the <strong style="color:#6699ff;">lining phase</strong>!',
    coloring:    'Your commission has moved to the <strong style="color:#66aaff;">clean up phase</strong>!',
    rendering:   'Your commission is now in the <strong style="color:#9966ff;">rendering phase</strong>!',
    finished:    'Your commission is <strong style="color:#aaaaff;">complete</strong>! Check your inbox — the final files will follow in a separate email.',
    declined:    'Unfortunately I\'m unable to take on your commission request at this time. Feel free to reach out if you\'d like to discuss further.',
    // legacy
    in_progress: 'Work has officially <strong style="color:#6699ff;">started</strong> on your commission! I\'ll send you progress updates along the way.',
    completed:   'Your commission is <strong style="color:#aaaaff;">complete</strong>! Check your inbox — the final files will follow in a separate email.',
};

/**
 * Send a status update email to the client, threaded to the original receipt.
 */
async function sendStatusUpdateEmail(env, { name, email, commissionId, status, commission_type, budget, reviewToken }) {
    try {
        if (!env.RESEND_API_KEY) return;

        const subject = STATUS_SUBJECT[status];
        const message = STATUS_MESSAGE[status];
        if (!subject || !message) return; // don't email on internal-only statuses

        const typeLabel = TYPE_LABELS[commission_type] || commission_type;
        const threadId = `<commission-${commissionId}@slogoc.com>`;
        const safeName = escHtml(name);

        await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${env.RESEND_API_KEY}`
            },
            body: JSON.stringify({
                from: 'Slogoc Commissions <commissions@slogoc.com>',
                to: [email],
                reply_to: 'slogoc@slogoc.com',
                subject: `Re: Commission Request Received — #${commissionId}`,
                headers: {
                    'In-Reply-To': threadId,
                    'References':  threadId,
                },
                html: `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#1a1a1a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:2rem;">
    <div style="background:#2a2a2a;border:1px solid #444;border-radius:12px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#3a3a6a,#2a2a4a);padding:1.5rem 2rem;text-align:center;">
        <h1 style="color:#fff;margin:0;font-size:1.3rem;">${subject}</h1>
        <p style="color:#aaaaff;margin:0.5rem 0 0;font-size:0.9rem;">Reference #${commissionId}</p>
      </div>
      <div style="padding:1.5rem 2rem;color:#ccc;">
        <p style="margin:0 0 1rem;">Hi <strong style="color:#fff;">${safeName}</strong>,</p>
        <p style="margin:0 0 1.5rem;">${message}</p>
        <table style="width:100%;border-collapse:collapse;">
          <tr><td colspan="2" style="padding:0.5rem 0;">
            <div style="color:#888;margin-bottom:0.3rem;">Type</div>
            <div style="color:#fff;">${typeLabel}</div>
          </td></tr>
          <tr><td colspan="2" style="padding:0.5rem 0;">
            <div style="color:#888;margin-bottom:0.3rem;">Status</div>
            <div style="color:#aaaaff;font-weight:bold;">${({'coloring':'Clean Up','w_coloring':'Waiting (Clean Up)'}[status] ?? status.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()))}</div>
          </td></tr>${budget ? `
          <tr><td colspan="2" style="padding:0.5rem 0;">
            <div style="color:#888;margin-bottom:0.3rem;">Price</div>
            <div style="color:#aaaaff;font-weight:bold;">${escHtml(budget)}</div>
          </td></tr>` : ''}
        </table>
        <div style="margin-top:1.5rem;padding-top:1rem;border-top:1px solid #444;">
          <p style="color:#aaaaff;font-size:0.85rem;margin:0;background:#1a1a3a;border:1px solid #3a3a6a;border-radius:6px;padding:0.6rem 0.8rem;">
            💬 <strong style="color:#fff;">You can reply to this email</strong> — any questions/additions/cancellations etc. will come straight to me!
          </p>
        </div>${reviewToken ? `
        <div style="margin-top:1rem;text-align:center;">
          <a href="https://slogoc.com/review?token=${reviewToken}"
             style="display:inline-block;background:#5555cc;color:#fff;text-decoration:none;padding:0.7rem 1.6rem;border-radius:8px;font-weight:bold;font-size:0.95rem;">
            ⭐ Leave a Review
          </a>
        </div>` : ''}
      </div>
    </div>
    <p style="text-align:center;color:#666;font-size:0.75rem;margin-top:1rem;">Slogoc Commissions</p>
  </div>
</body></html>`
            })
        });
    } catch (err) {
        console.error('Failed to send status update email:', err.message);
    }
}

/**
 * POST a rich embed to the Discord Incoming Webhook configured in DISCORD_WEBHOOK_URL.
 * No-ops silently if the env var is absent or the request fails.
 *
 * Used by onRequestPost (every new commission) — the artist gets an
 * @everyone ping in their private Discord with the full request payload
 * formatted as fields on a Discord embed.
 *
 * Failure mode: best-effort. We don't want a Discord outage to break commission
 * submissions, so any error here is logged and swallowed.
 */
async function notifyDiscord(env, { commissionId, name, name_platform, email, commission_type, commission_style, commission_size, commission_background, description, price, coupon_code, discountApplied, refCount }) {
    const webhookUrl = env.DISCORD_WEBHOOK_URL;
    if (!webhookUrl) return;

    const typeLabel = TYPE_LABELS[commission_type] || commission_type || '—';
    const styleLabel = { lineart: 'Lineart', flat_color: 'Flat Color', full_render: 'Full Render' }[commission_style] || commission_style || '—';
    const sizeLabel  = { bust: 'Bust', halfbody: 'Half Body', fullbody: 'Full Body', standard_ref_sheet: 'Standard Reference Sheet', custom_ref_sheet: 'Custom Reference Sheet', multiple_characters: 'Multiple Characters' }[commission_size] || commission_size || '—';
    // Issue #89: Updated labels
    const bgLabel    = { transparent: 'Simple', flat_color: 'Standard', detailed: 'Detailed' }[commission_background] || commission_background || '—';

    const fields = [
        { name: 'Name',       value: name,                         inline: true  },
        { name: 'Platform',   value: name_platform || '—',         inline: true  },
        { name: 'Email',      value: email,                        inline: false },
        { name: 'Type',       value: typeLabel,                    inline: true  },
        { name: 'Style',      value: styleLabel,                   inline: true  },
        { name: 'Size',       value: sizeLabel,                    inline: true  },
        { name: 'Background', value: bgLabel,                      inline: true  },
        { name: 'Price',      value: price || '—',                 inline: true  },
        { name: 'References', value: refCount > 0 ? `${refCount} image${refCount !== 1 ? 's' : ''}` : 'None', inline: true },
        { name: 'Description', value: description.length > 1024 ? description.slice(0, 1021) + '…' : description },
    ];

    if (coupon_code) {
        fields.push({ name: 'Coupon', value: `${coupon_code}${discountApplied ? ` — ${discountApplied}` : ''}`, inline: true });
    }

    try {
        await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                content: '@everyone',
                embeds: [{
                    title: `New Commission #${commissionId}`,
                    color: 0x7c3aed,
                    fields,
                    footer: { text: 'slogoc.com/commissions' },
                    timestamp: new Date().toISOString(),
                }]
            }),
        });
    } catch (err) {
        console.error('[discord-webhook] failed to notify:', err);
    }
}

/**
 * POST /api/commissions — Public (rate-limited)
 * Submit a new commission request. Accepts FormData with optional reference images.
 *
 * Flow:
 *   1. Rate-limit check (3 submissions per IP per hour)
 *   2. Parse + validate required fields, length limits, honeypot
 *   3. Validate coupon (if any) — server-side, source of truth
 *   4. Insert commission row with a gap-filled ID (see commission-id.js)
 *   5. Upload reference images to R2 under commissions/{id}/N-name.png
 *   6. Update commission row with the JSON array of R2 keys
 *   7. Increment rate-limit counter (only after success)
 *   8. Record coupon redemption + bump uses_count
 *   9. Send receipt to user + notification to owner via Resend
 *  10. Notify Discord webhook
 *  11. Return { success: true, id }
 *
 * /// SUGGESTION: steps 9-10 are blocking awaits before the response is
 * /// returned. That can add 1-3s to the user's "Submitting…" spinner for
 * /// no benefit — they don't need to wait for the email/webhook to fire.
 * /// Use ctx.waitUntil(Promise.all([sendEmails, notifyDiscord])) to fire
 * /// them after the response and return immediately.
 */
export async function onRequestPost({ request, env }) {
    try {
        const ip = request.headers.get('cf-connecting-ip') || 'unknown-ip';

        // --- Rate limiting: max 3 commissions per IP per hour ---
        const rateLimitKey = `commission_ratelimit:${ip}`;
        let submissions = await env.RATE_LIMITS.get(rateLimitKey);
        submissions = submissions ? parseInt(submissions, 10) : 0;

        if (submissions >= 3) {
            return new Response(JSON.stringify({
                error: 'You have submitted too many requests. Please try again later.'
            }), { status: 429, headers: { 'Content-Type': 'application/json' } });
        }

        const formData = await request.formData();

        const name = formData.get('name');
        const name_platform = formData.get('name_platform') || '';
        const email = formData.get('email');
        const discord = formData.get('discord');
        const commission_type = formData.get('commission_type');
        const commission_style = formData.get('commission_style') || null;
        const commission_size = formData.get('commission_size') || null;
        const commission_background = formData.get('commission_background') || null;
        const description = formData.get('description');
        const website = formData.get('website');
        const estimated_price = formData.get('estimated_price') || null;
        const gallery_agreed = formData.get('gallery_agreed') === 'yes' ? 'yes' : 'no';
        const coupon_code_raw = (formData.get('coupon_code') || '').trim().toUpperCase();

        // --- Honeypot check ---
        if (website) {
            return new Response(JSON.stringify({ success: true, id: 0 }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        // --- Validate required fields ---
        if (!name || !email || !commission_type || !description) {
            return new Response(JSON.stringify({
                error: 'Missing required fields: name, email, commission_type, description'
            }), { status: 400, headers: { 'Content-Type': 'application/json' } });
        }

        if (!email.includes('@') || !email.includes('.')) {
            return new Response(JSON.stringify({
                error: 'Please provide a valid email address.'
            }), { status: 400, headers: { 'Content-Type': 'application/json' } });
        }

        // --- Length limits ---
        if (name.length > 100) {
            return new Response(JSON.stringify({ error: 'Name must be 100 characters or fewer.' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
        }
        if (email.length > 254) {
            return new Response(JSON.stringify({ error: 'Email must be 254 characters or fewer.' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
        }
        if (discord && discord.length > 100) {
            return new Response(JSON.stringify({ error: 'Discord username must be 100 characters or fewer.' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
        }
        if (description.length > 2000) {
            return new Response(JSON.stringify({ error: 'Description must be 2000 characters or fewer.' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
        }

        // --- Validate and apply coupon (if provided) ---
        let appliedCoupon = null;
        let price = estimated_price || 'Custom';
        let originalPrice = price;
        let discountApplied = null;
        let coupon_code = null;

        if (coupon_code_raw) {
            const coupon = await env.DB.prepare(
                'SELECT * FROM Coupons WHERE code = ? AND active = 1'
            ).bind(coupon_code_raw).first();

            // Use date-string comparison (UTC) so expiry is inclusive of the expiry day,
            // matching the behaviour of the /validate endpoint.
            const today = new Date().toISOString().split('T')[0];
            const isExpired = coupon?.expires_at && coupon.expires_at.split('T')[0] < today;
            const isExhausted = coupon?.max_uses !== null && coupon?.uses_count >= coupon?.max_uses;

            if (coupon && !isExpired && !isExhausted) {
                // Enforce locked style/size — reject if the submitted values don't match.
                if (coupon.locked_style && commission_style !== coupon.locked_style) {
                    return new Response(JSON.stringify({ error: 'This coupon is only valid for a specific commission style.' }), {
                        status: 400, headers: { 'Content-Type': 'application/json' }
                    });
                }
                const VALID_SIZES = ['bust', 'halfbody', 'fullbody', 'standard_ref_sheet', 'custom_ref_sheet', 'multiple_characters'];
                if (coupon.locked_size && VALID_SIZES.includes(coupon.locked_size) && commission_size !== coupon.locked_size) {
                    return new Response(JSON.stringify({ error: 'This coupon is only valid for a specific commission size.' }), {
                        status: 400, headers: { 'Content-Type': 'application/json' }
                    });
                }
                const VALID_BACKGROUNDS = ['transparent', 'flat_color', 'detailed'];
                if (coupon.locked_background && VALID_BACKGROUNDS.includes(coupon.locked_background) && commission_background !== coupon.locked_background) {
                    return new Response(JSON.stringify({ error: 'This coupon is only valid for a specific background option.' }), {
                        status: 400, headers: { 'Content-Type': 'application/json' }
                    });
                }

                appliedCoupon = coupon;
                coupon_code = coupon.code;

                if (coupon.discount_type === 'free') {
                    discountApplied = `Free Service (${coupon.code})`;
                    price = '$0';
                } else if (coupon.discount_type === 'percentage') {
                    discountApplied = `${coupon.discount_value}% off (${coupon.code})`;
                    const baseNum = parseInt((estimated_price || '0').replace(/[^0-9]/g, ''), 10) || 0;
                    const discounted = Math.max(0, Math.round(baseNum * (1 - coupon.discount_value / 100)));
                    price = `$${discounted}`;
                } else if (coupon.discount_type === 'amount') {
                    discountApplied = `$${coupon.discount_value} off (${coupon.code})`;
                    const baseNum = parseInt((estimated_price || '0').replace(/[^0-9]/g, ''), 10) || 0;
                    const discounted = Math.max(0, baseNum - coupon.discount_value);
                    price = `$${discounted}`;
                }
            }
        }

        // --- Insert with gap-fill ID (fills lowest available gap, e.g. 4 before 5) ---
        const commissionId = await findNextCommissionIdD1(env.DB);
        await env.DB.prepare(
            `INSERT INTO Commissions (id, name, name_platform, email, discord, commission_type, commission_style, description, reference_urls, budget, gallery_agreed, ip_address, coupon_code, discount_applied)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(
            commissionId,
            name,
            name_platform || null,
            email,
            discord || null,
            commission_type,
            commission_style,
            description,
            null,   // images uploaded next, keyed by this ID
            price,  // store discounted price in budget column
            gallery_agreed,
            ip,
            coupon_code,
            discountApplied
        ).run();

        // --- Upload reference images to R2 under commissions/{id}/ ---
        // Up to 10 images per submission (matches client-side MAX_IMAGES).
        // Filenames are sanitized to alphanumeric + dot + hyphen so weird
        // characters from clients' file managers don't break R2 keys.
        /// SUGGESTION: this for-loop awaits each put() sequentially. The
        /// puts are independent — collect them and run via Promise.all().
        /// For 5 reference images this is ~5x faster.
        const referenceKeys = [];
        for (let i = 0; i < 10; i++) {
            const file = formData.get(`ref_image_${i}`);
            if (!file || typeof file === 'string') continue;

            // Validate size (50MB max per image)
            // Matches the client-side cap; this is the server-side safety net.
            if (file.size > 50 * 1024 * 1024) continue;

            const safeName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
            // Path: commissions/42/0-ref_image.png
            const key = `commissions/${commissionId}/${i}-${safeName}`;

            const arrayBuffer = await file.arrayBuffer();
            await env.MEDIA_BUCKET.put(key, arrayBuffer, {
                httpMetadata: { contentType: file.type }
            });

            referenceKeys.push(key);
        }

        // --- Update the DB row with the uploaded image keys ---
        if (referenceKeys.length > 0) {
            await env.DB.prepare(
                `UPDATE Commissions SET reference_urls = ? WHERE id = ?`
            ).bind(JSON.stringify(referenceKeys), commissionId).run();
        }

        // --- Increment rate limit counter (1 hour TTL) ---
        await env.RATE_LIMITS.put(rateLimitKey, (submissions + 1).toString(), { expirationTtl: 3600 });

        // --- Record coupon redemption and increment usage count ---
        if (appliedCoupon) {
            try {
                await env.DB.prepare(
                    'INSERT INTO CouponRedemptions (coupon_id, commission_id) VALUES (?, ?)'
                ).bind(appliedCoupon.id, commissionId).run();
                await env.DB.prepare(
                    'UPDATE Coupons SET uses_count = uses_count + 1 WHERE id = ?'
                ).bind(appliedCoupon.id).run();
            } catch (couponErr) {
                console.error('Failed to record coupon redemption:', couponErr.message);
            }
        }

        // --- Send emails (receipt to user + notification to owner) ---
        /// SUGGESTION: this await blocks the response by ~1-2s while
        /// Resend's API responds. Move to ctx.waitUntil() to fire-and-forget
        /// so the user gets their "submitted" confirmation immediately.
        await sendEmails(env, {
            name, name_platform, email, discord, commission_type, description,
            price, commissionId, gallery_agreed, originalPrice, discountApplied
        });

        // --- Notify Discord ---
        /// SUGGESTION: same as above — Discord webhook call can run in
        /// the background. Combine both into one ctx.waitUntil(Promise.all([...])).
        await notifyDiscord(env, {
            commissionId, name, name_platform, email,
            commission_type, commission_style, commission_size, commission_background,
            description, price, coupon_code: coupon_code_raw || null,
            discountApplied: discountApplied || null,
            refCount: referenceKeys.length,
        });

        return new Response(JSON.stringify({
            success: true,
            id: commissionId
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });

    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' }
        });
    }
}

/**
 * GET /api/commissions — Admin only
 * List all commissions, optionally filtered by status.
 *
 * Query params:
 *   ?status=pending     — filter to one status
 *   ?trash=true         — return only soft-deleted commissions
 *   (no params)         — all non-deleted, oldest first
 *
 * reference_urls is stored as a JSON string in D1 (since SQLite has no
 * native array type) — we parse it server-side here so the client gets
 * a real array.
 */
export async function onRequestGet({ request, env }) {
    try {
        const auth = await checkAdminPasscode(request, env);
        if (!auth.authorized) return auth.response;

        const url = new URL(request.url);
        const statusFilter = url.searchParams.get('status');
        const trash = url.searchParams.get('trash') === 'true';

        let query;
        let params = [];

        if (trash) {
            query = 'SELECT * FROM Commissions WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC';
        } else if (statusFilter) {
            query = 'SELECT * FROM Commissions WHERE status = ? AND deleted_at IS NULL ORDER BY created_at ASC';
            params = [statusFilter];
        } else {
            query = 'SELECT * FROM Commissions WHERE deleted_at IS NULL ORDER BY created_at ASC';
        }

        const stmt = env.DB.prepare(query);
        const { results } = params.length > 0 ? await stmt.bind(...params).all() : await stmt.all();

        // Parse reference_urls from JSON string
        const commissions = results.map(c => ({
            ...c,
            reference_urls: c.reference_urls ? JSON.parse(c.reference_urls) : []
        }));

        return new Response(JSON.stringify(commissions), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        });

    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' }
        });
    }
}

/**
 * PATCH /api/commissions?id=<id> — Admin only
 * Update commission status and/or admin notes.
 *
 * Two distinct shapes:
 *   { restore: true }                 → un-soft-delete from trash
 *   { status?, admin_notes?, budget? } → field-by-field update
 *
 * Important side-effects when status changes:
 *   - First time reaching 'finished' → mint a UUID review_token (one-shot)
 *   - 'finished' or 'completed'      → record finished_at timestamp
 *   - Status mapped in STATUS_SUBJECT → email client (once per status)
 *
 * The "once per status" check uses the emails_sent column (JSON array of
 * keys + snapshot metadata). Re-opening a commission and re-finishing
 * doesn't trigger a duplicate review request — see alreadySent() below.
 */
export async function onRequestPatch({ request, env }) {
    try {
        const auth = await checkAdminPasscode(request, env);
        if (!auth.authorized) return auth.response;

        const url = new URL(request.url);
        const id = url.searchParams.get('id');

        if (!id) {
            return new Response(JSON.stringify({ error: 'Commission ID is required' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        const body = await request.json();

        // Handle restore from trash
        if (body.restore === true) {
            const result = await env.DB.prepare(
                "UPDATE Commissions SET deleted_at = NULL WHERE id = ? AND deleted_at IS NOT NULL RETURNING id"
            ).bind(id).first();
            if (!result) {
                return new Response(JSON.stringify({ error: 'Commission not found in trash' }), {
                    status: 404,
                    headers: { 'Content-Type': 'application/json' }
                });
            }
            return new Response(JSON.stringify({ success: true }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        const { status, admin_notes, budget } = body;

        // Read current emails_sent, budget, and commission_type before building
        // the update so we can snapshot the exact values sent in each email.
        const currentRow = await env.DB.prepare(
            'SELECT emails_sent, budget, commission_type FROM Commissions WHERE id = ?'
        ).bind(id).first();
        if (!currentRow) {
            return new Response(JSON.stringify({ error: 'Commission not found' }), {
                status: 404, headers: { 'Content-Type': 'application/json' }
            });
        }
        const emailsSent = JSON.parse(currentRow.emails_sent || '[]');

        // Support both legacy string entries ["accepted"] and new snapshot objects
        // [{ key, sentAt, budget, commission_type }] in the same array.
        const emailKeyOf = e => (typeof e === 'string' ? e : e.key);
        const alreadySent = key => emailsSent.some(e => emailKeyOf(e) === key);

        // Build dynamic update
        const updates = [];
        const values = [];

        if (status !== undefined) {
            const validStatuses = [
                'pending', 'accepted', 'in_progress', 'completed', 'declined',
                'sketching', 'w_sketch', 'lining', 'w_lining',
                'coloring', 'w_coloring', 'rendering', 'w_rendering', 'finished',
            ];
            if (!validStatuses.includes(status)) {
                return new Response(JSON.stringify({
                    error: `Invalid status. Must be one of: ${validStatuses.join(', ')}`
                }), { status: 400, headers: { 'Content-Type': 'application/json' } });
            }
            updates.push('status = ?');
            values.push(status);
        }

        if (admin_notes !== undefined) {
            updates.push('admin_notes = ?');
            values.push(admin_notes);
        }

        if (budget !== undefined) {
            updates.push('budget = ?');
            values.push(budget || null);
        }

        // Only generate a review token the first time 'finished' is reached —
        // reopening and re-finishing should not produce a second review request.
        let reviewToken = null;
        if (status === 'finished' && !alreadySent('finished')) {
            reviewToken = crypto.randomUUID();
            updates.push('review_token = ?');
            values.push(reviewToken);
        }

        // Record the finished timestamp when commission is completed
        if (status === 'finished' || status === 'completed') {
            updates.push("finished_at = datetime('now')");
        }

        // Decide whether to send an email for this status transition.
        // STATUS_SUBJECT is defined above — statuses not in it (e.g. w_* waiting
        // stages, pending) never trigger emails.
        const shouldEmail = status !== undefined &&
            STATUS_SUBJECT[status] !== undefined &&
            !alreadySent(status);

        if (shouldEmail) {
            // Snapshot the values actually sent so the admin preview always
            // shows what the client received, even if price changes later.
            // budget: prefer the incoming value (being set right now), fall
            // back to what's currently stored.
            const snapshotBudget = budget !== undefined ? budget : currentRow.budget;
            const snapshot = {
                key:             status,
                sentAt:          new Date().toISOString(),
                budget:          snapshotBudget ?? null,
                commission_type: currentRow.commission_type,
            };
            updates.push('emails_sent = ?');
            values.push(JSON.stringify([...emailsSent, snapshot]));
        }

        if (updates.length === 0) {
            return new Response(JSON.stringify({ error: 'Nothing to update. Provide status and/or admin_notes.' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        updates.push("updated_at = datetime('now')");
        values.push(id);

        const result = await env.DB.prepare(
            `UPDATE Commissions SET ${updates.join(', ')} WHERE id = ? RETURNING *`
        ).bind(...values).first();

        if (!result) {
            return new Response(JSON.stringify({ error: 'Commission not found' }), {
                status: 404,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        // Send email only if this is the first time we're hitting this status.
        if (shouldEmail) {
            await sendStatusUpdateEmail(env, {
                name:            result.name,
                email:           result.email,
                commissionId:    result.id,
                status:          result.status,
                commission_type: result.commission_type,
                budget:          result.budget,
                reviewToken,
            });
        }

        return new Response(JSON.stringify({ success: true, commission: result }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        });

    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' }
        });
    }
}

/**
 * DELETE /api/commissions?id=<id> — Admin only
 * Soft-delete a commission. Only allowed for completed or declined commissions.
 *
 * Sets deleted_at = now() rather than removing the row, so admin can
 * still restore later via PATCH { restore: true }. Active in-progress
 * commissions can't be trashed — must be finished/declined first to avoid
 * accidentally orphaning client work.
 */
export async function onRequestDelete({ request, env }) {
    try {
        const auth = await checkAdminPasscode(request, env);
        if (!auth.authorized) return auth.response;

        const url = new URL(request.url);
        const id = url.searchParams.get('id');
        if (!id) {
            return new Response(JSON.stringify({ error: 'Commission ID is required' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        const c = await env.DB.prepare(
            'SELECT status FROM Commissions WHERE id = ? AND deleted_at IS NULL'
        ).bind(id).first();

        if (!c) {
            return new Response(JSON.stringify({ error: 'Commission not found' }), {
                status: 404,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        if (!['completed', 'declined', 'finished'].includes(c.status)) {
            return new Response(JSON.stringify({ error: 'Only completed, finished, or declined commissions can be deleted.' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        await env.DB.prepare(
            "UPDATE Commissions SET deleted_at = datetime('now') WHERE id = ?"
        ).bind(id).run();

        return new Response(JSON.stringify({ success: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        });

    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' }
        });
    }
}
