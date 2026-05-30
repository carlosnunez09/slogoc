// ═══════════════════════════════════════════════════════════════════════════
// /api/reviews/submit — public review submission via one-time token.
// ═══════════════════════════════════════════════════════════════════════════
//
// Triggered when a client clicks the "Leave a Review" link in their
// commission-complete email. Token is a UUID minted when commission status
// first reaches 'finished' (see commissions.js PATCH handler).
//
// Flow:
//   1. Look up the commission by token (404 if it's been used or doesn't exist)
//   2. Validate the review payload (ratings in 1-5, lengths, etc.)
//   3. Insert review row with status='pending' (admin must approve before
//      it appears on the public queue)
//   4. NULL the token so this link can't be used again
//   5. If private_feedback was provided, email it to the artist directly
//
// /// SUGGESTION: same escHtml helper as commissions.js and contact.js.
// /// Extract once.

function escHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/**
 * POST /api/reviews/submit?token=<uuid>
 * Public — rate-limited (3/IP/hour).
 * Validates token, inserts review, nulls token, optionally emails private feedback.
 */
export async function onRequestPost({ request, env }) {
    try {
        const ip = request.headers.get('cf-connecting-ip') || 'unknown-ip';

        // Rate limit: 3 submissions per IP per hour
        const rateLimitKey = `review_ratelimit:${ip}`;
        let submissions = await env.RATE_LIMITS.get(rateLimitKey);
        submissions = submissions ? parseInt(submissions, 10) : 0;

        if (submissions >= 3) {
            return new Response(JSON.stringify({
                error: 'Too many review submissions. Please try again later.'
            }), { status: 429, headers: { 'Content-Type': 'application/json' } });
        }

        const url = new URL(request.url);
        const token = url.searchParams.get('token');

        if (!token) {
            return new Response(JSON.stringify({ error: 'Missing token.' }), {
                status: 400, headers: { 'Content-Type': 'application/json' }
            });
        }

        // Look up commission by token
        const commission = await env.DB.prepare(
            'SELECT id FROM Commissions WHERE review_token = ?'
        ).bind(token).first();

        if (!commission) {
            return new Response(JSON.stringify({ error: 'invalid_token' }), {
                status: 404, headers: { 'Content-Type': 'application/json' }
            });
        }

        const body = await request.json();
        const { nickname, overall_rating, communication_rating, turnaround_rating, cost_rating, review_text, private_feedback } = body;

        // Validate required fields
        if (!nickname || typeof nickname !== 'string' || nickname.trim().length === 0) {
            return new Response(JSON.stringify({ error: 'Nickname is required.' }), {
                status: 400, headers: { 'Content-Type': 'application/json' }
            });
        }
        if (nickname.length > 100) {
            return new Response(JSON.stringify({ error: 'Nickname must be 100 characters or fewer.' }), {
                status: 400, headers: { 'Content-Type': 'application/json' }
            });
        }

        // overall_rating is required
        const overallN = parseInt(overall_rating, 10);
        if (!Number.isInteger(overallN) || overallN < 1 || overallN > 5) {
            return new Response(JSON.stringify({ error: 'overall_rating must be a number between 1 and 5.' }), {
                status: 400, headers: { 'Content-Type': 'application/json' }
            });
        }

        // sub-ratings are optional — if provided must be 1-5
        const optionalRatings = { communication_rating, turnaround_rating, cost_rating };
        for (const [field, val] of Object.entries(optionalRatings)) {
            if (val !== null && val !== undefined) {
                const n = parseInt(val, 10);
                if (!Number.isInteger(n) || n < 1 || n > 5) {
                    return new Response(JSON.stringify({ error: `${field} must be a number between 1 and 5.` }), {
                        status: 400, headers: { 'Content-Type': 'application/json' }
                    });
                }
            }
        }

        if (review_text && review_text.length > 1000) {
            return new Response(JSON.stringify({ error: 'Review text must be 1000 characters or fewer.' }), {
                status: 400, headers: { 'Content-Type': 'application/json' }
            });
        }
        if (private_feedback && private_feedback.length > 1000) {
            return new Response(JSON.stringify({ error: 'Private feedback must be 1000 characters or fewer.' }), {
                status: 400, headers: { 'Content-Type': 'application/json' }
            });
        }

        const parseOptional = v => (v !== null && v !== undefined) ? parseInt(v, 10) : null;

        // Insert review
        await env.DB.prepare(`
            INSERT INTO Reviews (commission_id, nickname, overall_rating, communication_rating, turnaround_rating, cost_rating, review_text, private_feedback)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(
            commission.id,
            nickname.trim(),
            parseInt(overall_rating, 10),
            parseOptional(communication_rating),
            parseOptional(turnaround_rating),
            parseOptional(cost_rating),
            review_text ? review_text.trim() : null,
            private_feedback ? private_feedback.trim() : null
        ).run();

        // Null the token — single use
        await env.DB.prepare(
            'UPDATE Commissions SET review_token = NULL WHERE id = ?'
        ).bind(commission.id).run();

        // Increment rate limit counter (1-hour TTL)
        await env.RATE_LIMITS.put(rateLimitKey, (submissions + 1).toString(), { expirationTtl: 3600 });

        // Email private feedback to owner if provided
        if (private_feedback && private_feedback.trim() && env.RESEND_API_KEY) {
            const safeFeedback = escHtml(private_feedback.trim());
            const safeNickname = escHtml(nickname.trim());
            await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${env.RESEND_API_KEY}`
                },
                body: JSON.stringify({
                    from: 'Slogoc Commissions <commissions@slogoc.com>',
                    to: ['slogoc@slogoc.com'],
                    subject: `Private feedback from commission #${commission.id}`,
                    html: `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#1a1a1a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:2rem;">
    <div style="background:#2a2a2a;border:1px solid #444;border-radius:12px;padding:1.5rem 2rem;color:#ccc;">
      <h2 style="color:#fff;margin:0 0 1rem;">Private Improvement Feedback</h2>
      <p style="margin:0 0 0.5rem;color:#888;">Commission #${commission.id} — from <strong style="color:#fff;">${safeNickname}</strong></p>
      <p style="margin:1rem 0 0;white-space:pre-wrap;">${safeFeedback}</p>
    </div>
  </div>
</body></html>`
                })
            });
        }

        return new Response(JSON.stringify({ success: true }), {
            status: 201, headers: { 'Content-Type': 'application/json' }
        });

    } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), {
            status: 500, headers: { 'Content-Type': 'application/json' }
        });
    }
}
