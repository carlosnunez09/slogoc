// ═══════════════════════════════════════════════════════════════════════════
// /api/contact — public-facing contact form endpoint.
// ═══════════════════════════════════════════════════════════════════════════
//
// Triggered by the Contact tab. Sends two emails via Resend:
//   1. Notification to slogoc@slogoc.com with reply_to = sender's email
//   2. Confirmation back to the sender ("got your message")
//
// Anti-spam: per-IP rate limit (5/hour) + honeypot field. Like commissions.js,
// the rate-limit counter is bumped AFTER success — so a bad input doesn't
// "spend" a slot.
//
// /// SUGGESTION: same escHtml helper as commissions.js. Extract to a shared
// /// utils/html.js so the two stay in sync.

/** Escape user-supplied strings before embedding them in HTML email bodies. */
function escHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export async function onRequestPost({ request, env }) {
    try {
        // --- Rate limiting: max 5 contact messages per IP per hour ---
        // Separate KV key prefix from the admin-passcode rate limit so a
        // bot hammering the contact form doesn't lock out the admin too.
        const ip = request.headers.get('cf-connecting-ip') || 'unknown-ip';
        const rateLimitKey = `contact_ratelimit:${ip}`;
        let submissions = await env.RATE_LIMITS.get(rateLimitKey);
        submissions = submissions ? parseInt(submissions, 10) : 0;

        if (submissions >= 5) {
            return Response.json({
                error: 'Too many messages sent. Please try again later.'
            }, { status: 429 });
        }

        let body;
        try {
            body = await request.json();
        } catch {
            return Response.json({ error: 'Invalid JSON.' }, { status: 400 });
        }

        const { name, email, message, website } = body;

        // Honeypot — bots fill this field
        // Return a fake success so the bot thinks it worked and moves on.
        // (Returning an error would tell them the form has a honeypot,
        // making the next bot smarter about avoiding it.)
        if (website) {
            return Response.json({ ok: true });
        }

        if (!name?.trim() || !email?.trim() || !message?.trim()) {
            return Response.json({ error: 'Name, email, and message are required.' }, { status: 400 });
        }

        if (!email.includes('@') || !email.includes('.')) {
            return Response.json({ error: 'Please enter a valid email address.' }, { status: 400 });
        }

        // --- Length limits ---
        if (name.trim().length > 100) {
            return Response.json({ error: 'Name must be 100 characters or fewer.' }, { status: 400 });
        }
        if (email.trim().length > 254) {
            return Response.json({ error: 'Email must be 254 characters or fewer.' }, { status: 400 });
        }
        if (message.trim().length > 2000) {
            return Response.json({ error: 'Message must be 2000 characters or fewer.' }, { status: 400 });
        }

        if (!env.RESEND_API_KEY) {
            console.log('RESEND_API_KEY not set — skipping email.');
            return Response.json({ ok: true });
        }

        const fromEmail = 'contact@slogoc.com';
        const ownerEmail = 'slogoc@slogoc.com';

        const safeName    = escHtml(name.trim());
        const safeEmail   = escHtml(email.trim());
        const safeMessage = escHtml(message.trim());

        const headers = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${env.RESEND_API_KEY}`
        };

        // ── Notification to owner ─────────────────────────────────────────────
        const ownerRes = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers,
            body: JSON.stringify({
                from: `Slogoc Contact <${fromEmail}>`,
                to: [ownerEmail],
                reply_to: email.trim(),
                subject: `📬 New message from ${name.trim()}`,
                html: `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#1a1a1a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:2rem;">
    <div style="background:#2a2a2a;border:1px solid #444;border-radius:12px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#3a3a6a,#2a2a4a);padding:1.5rem 2rem;text-align:center;">
        <h1 style="color:#fff;margin:0;font-size:1.3rem;">New Contact Message</h1>
      </div>
      <div style="padding:1.5rem 2rem;color:#ccc;">
        <table style="width:100%;border-collapse:collapse;">
          <tr><td style="padding:0.5rem 0;color:#888;width:80px;vertical-align:top;">Name</td><td style="padding:0.5rem 0;color:#fff;font-weight:bold;">${safeName}</td></tr>
          <tr><td style="padding:0.5rem 0;color:#888;vertical-align:top;">Email</td><td style="padding:0.5rem 0;"><a href="mailto:${safeEmail}" style="color:#aaaaff;">${safeEmail}</a></td></tr>
          <tr><td style="padding:0.5rem 0;color:#888;vertical-align:top;">Message</td><td style="padding:0.5rem 0;color:#ddd;white-space:pre-wrap;">${safeMessage}</td></tr>
        </table>
        <div style="margin-top:1.5rem;padding-top:1rem;border-top:1px solid #444;">
          <p style="color:#aaa;font-size:0.85rem;margin:0;">Reply directly to this email to respond to ${safeName}.</p>
        </div>
      </div>
    </div>
  </div>
</body></html>`
            })
        });

        if (!ownerRes.ok) {
            const errText = await ownerRes.text();
            console.error(`Resend owner notification failed [${ownerRes.status}]:`, errText);
            return Response.json({ error: 'Failed to send message. Please try again.' }, { status: 500 });
        }

        // ── Confirmation to sender ────────────────────────────────────────────
        const confirmRes = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers,
            body: JSON.stringify({
                from: `Slogoc <${fromEmail}>`,
                to: [email.trim()],
                reply_to: ownerEmail,
                subject: `Message received — I'll be in touch!`,
                html: `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#1a1a1a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:2rem;">
    <div style="background:#2a2a2a;border:1px solid #444;border-radius:12px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#3a3a6a,#2a2a4a);padding:1.5rem 2rem;text-align:center;">
        <h1 style="color:#fff;margin:0;font-size:1.3rem;">Got your message!</h1>
      </div>
      <div style="padding:1.5rem 2rem;color:#ccc;">
        <p style="margin:0 0 1rem;">Hi <strong style="color:#fff;">${safeName}</strong>,</p>
        <p style="margin:0 0 1.5rem;">Thanks for reaching out! I received your message and will get back to you soon at <a href="mailto:${safeEmail}" style="color:#aaaaff;">${safeEmail}</a>.</p>
        <div style="background:#1a1a2a;border:1px solid #444;border-radius:8px;padding:1rem 1.2rem;margin-bottom:1.5rem;">
          <p style="color:#888;font-size:0.8rem;margin:0 0 0.5rem;text-transform:uppercase;letter-spacing:1px;">Your message</p>
          <p style="color:#ddd;margin:0;white-space:pre-wrap;font-size:0.9rem;">${safeMessage}</p>
        </div>
        <p style="color:#aaa;font-size:0.85rem;margin:0;">Feel free to reply to this email with any follow-up questions.</p>
      </div>
    </div>
    <p style="text-align:center;color:#666;font-size:0.75rem;margin-top:1rem;">Slogoc</p>
  </div>
</body></html>`
            })
        });

        if (!confirmRes.ok) {
            // Non-fatal — owner was notified, just log the failure
            console.warn(`Resend confirmation to sender failed [${confirmRes.status}]`);
        }

        // Increment rate limit counter (1 hour TTL)
        await env.RATE_LIMITS.put(rateLimitKey, (submissions + 1).toString(), { expirationTtl: 3600 });

        return Response.json({ ok: true });

    } catch (err) {
        console.error('Contact API error:', err);
        return Response.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
    }
}
