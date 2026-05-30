// ═══════════════════════════════════════════════════════════════════════════
// /api/coupons/validate — PUBLIC coupon checker for the commission form.
// ═══════════════════════════════════════════════════════════════════════════
//
// Called when the user types a coupon code and clicks "Apply" on the
// commission request form. This endpoint ONLY validates — it does not
// redeem the coupon. Redemption happens server-side when the commission
// is actually submitted (see commissions.js POST handler).
//
// Returns expiry / usage-limit info in the response so the frontend can
// show "expired" / "out of uses" feedback. Locked style/size/background
// are returned too so the frontend can disable those dropdowns.

/**
 * POST /api/coupons/validate — Public (rate-limited)
 * Validates a coupon code without redeeming it.
 * Body: { code: string }
 * Returns: { valid: true, discount_type, discount_value, description }
 *       or { valid: false, error: string }
 */
export async function onRequestPost({ request, env }) {
    try {
        const ip = request.headers.get('cf-connecting-ip') || 'unknown-ip';

        // Rate limit: 15 validation attempts per IP per minute
        // Higher than the admin rate-limit because legitimate users may
        // mistype a code a few times. Low enough that brute-forcing a
        // coupon code space is impractical.
        const rlKey = `coupon_validate:${ip}`;
        let attempts = await env.RATE_LIMITS.get(rlKey);
        attempts = attempts ? parseInt(attempts, 10) : 0;
        if (attempts >= 15) {
            return new Response(JSON.stringify({ valid: false, error: 'Too many attempts. Please wait a moment.' }), {
                status: 429, headers: { 'Content-Type': 'application/json' }
            });
        }
        await env.RATE_LIMITS.put(rlKey, (attempts + 1).toString(), { expirationTtl: 60 });

        const body = await request.json();
        const code = (body.code || '').trim().toUpperCase();

        if (!code) {
            return new Response(JSON.stringify({ valid: false, error: 'No code provided.' }), {
                status: 400, headers: { 'Content-Type': 'application/json' }
            });
        }

        const coupon = await env.DB.prepare(
            'SELECT * FROM Coupons WHERE code = ? AND active = 1'
        ).bind(code).first();

        if (!coupon) {
            return new Response(JSON.stringify({ valid: false, error: 'Invalid or inactive coupon code.' }), {
                status: 200, headers: { 'Content-Type': 'application/json' }
            });
        }

        // Check expiry — compare date strings to avoid timezone issues
        // A coupon with expires_at "2026-04-16" is valid through that entire day
        if (coupon.expires_at) {
            const expiryDate = coupon.expires_at.split('T')[0];
            const today = new Date().toISOString().split('T')[0];
            if (expiryDate < today) {
                return new Response(JSON.stringify({ valid: false, error: 'This coupon has expired.' }), {
                    status: 200, headers: { 'Content-Type': 'application/json' }
                });
            }
        }

        // Check usage limit
        if (coupon.max_uses !== null && coupon.uses_count >= coupon.max_uses) {
            return new Response(JSON.stringify({ valid: false, error: 'This coupon has reached its usage limit.' }), {
                status: 200, headers: { 'Content-Type': 'application/json' }
            });
        }

        const description = coupon.discount_type === 'free'
            ? 'Free service'
            : coupon.discount_type === 'amount'
            ? `$${coupon.discount_value} off`
            : `${coupon.discount_value}% off`;

        return new Response(JSON.stringify({
            valid: true,
            code: coupon.code,
            discount_type: coupon.discount_type,
            discount_value: coupon.discount_value,
            locked_style: coupon.locked_style || null,
            locked_size: coupon.locked_size || null,
            locked_background: coupon.locked_background || null,
            description,
        }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        });
    } catch (err) {
        return new Response(JSON.stringify({ valid: false, error: 'Server error.' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' }
        });
    }
}
