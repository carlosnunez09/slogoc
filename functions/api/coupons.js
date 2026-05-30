// ═══════════════════════════════════════════════════════════════════════════
// /api/coupons — admin CRUD for discount codes.
// ═══════════════════════════════════════════════════════════════════════════
//
// Schema (Coupons table):
//   code               — uppercase A-Z 0-9 _ -, unique
//   discount_type      — 'percentage' | 'amount' | 'free'
//   discount_value     — number (% for percentage, $ for amount, null for free)
//   max_uses           — null = unlimited
//   uses_count         — bumped on each successful redemption (commissions.js)
//   expires_at         — ISO date (inclusive — valid through that whole day)
//   locked_style/size/background — optional constraints on what the coupon applies to
//
// The PUBLIC validation endpoint lives in coupons/validate.js — this file
// is admin-only.

import { checkAdminPasscode } from './auth';

/**
 * GET /api/coupons — Admin only
 * List all coupons with redemption counts.
 *
 * LEFT JOIN + COUNT() pulls each coupon's actual redemption count from
 * CouponRedemptions in one query. Note: redemption_count may differ from
 * uses_count if redemptions were ever deleted manually.
 */
export async function onRequestGet({ request, env }) {
    try {
        const auth = await checkAdminPasscode(request, env);
        if (!auth.authorized) return auth.response;

        const { results } = await env.DB.prepare(`
            SELECT c.*,
                   COUNT(r.id) AS redemption_count
            FROM Coupons c
            LEFT JOIN CouponRedemptions r ON r.coupon_id = c.id
            GROUP BY c.id
            ORDER BY c.created_at DESC
        `).all();

        return new Response(JSON.stringify(results), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        });
    } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' }
        });
    }
}

/**
 * POST /api/coupons — Admin only
 * Create a new coupon.
 * Body: { code, discount_type, discount_value, max_uses, expires_at, notes }
 *
 * Validation:
 *   - Code is sanitized to /A-Z0-9_-/ and uppercased — so "freeart!!" becomes "FREEART".
 *   - Length 2-32, otherwise rejected.
 *   - For percentage type, value must be 1-100.
 *   - For amount type, value must be > 0.
 *   - locked_style/size/background only accepted if they match the known whitelist.
 *
 * UNIQUE constraint on `code` is caught at the catch level → 409 Conflict.
 */
export async function onRequestPost({ request, env }) {
    try {
        const auth = await checkAdminPasscode(request, env);
        if (!auth.authorized) return auth.response;

        const body = await request.json();
        const { code, discount_type, discount_value, max_uses, expires_at, notes, locked_style, locked_size, locked_background } = body;

        if (!code || !code.trim()) {
            return new Response(JSON.stringify({ error: 'Coupon code is required.' }), {
                status: 400, headers: { 'Content-Type': 'application/json' }
            });
        }

        const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
        if (cleanCode.length < 2 || cleanCode.length > 32) {
            return new Response(JSON.stringify({ error: 'Code must be 2–32 alphanumeric characters.' }), {
                status: 400, headers: { 'Content-Type': 'application/json' }
            });
        }

        if (!['percentage', 'amount', 'free'].includes(discount_type)) {
            return new Response(JSON.stringify({ error: 'discount_type must be "percentage", "amount", or "free".' }), {
                status: 400, headers: { 'Content-Type': 'application/json' }
            });
        }

        if (discount_type === 'percentage') {
            const val = parseFloat(discount_value);
            if (isNaN(val) || val <= 0 || val > 100) {
                return new Response(JSON.stringify({ error: 'discount_value must be 1–100 for percentage discounts.' }), {
                    status: 400, headers: { 'Content-Type': 'application/json' }
                });
            }
        }

        if (discount_type === 'amount') {
            const val = parseFloat(discount_value);
            if (isNaN(val) || val <= 0) {
                return new Response(JSON.stringify({ error: 'discount_value must be a positive dollar amount.' }), {
                    status: 400, headers: { 'Content-Type': 'application/json' }
                });
            }
        }

        const VALID_STYLES = ['lineart', 'flat_color', 'full_render'];
        const VALID_SIZES = ['bust', 'halfbody', 'fullbody', 'standard_ref_sheet', 'custom_ref_sheet', 'multiple_characters'];
        const VALID_BACKGROUNDS = ['transparent', 'flat_color', 'detailed'];
        const lockedStyleVal = locked_style && VALID_STYLES.includes(locked_style) ? locked_style : null;
        const lockedSizeVal = locked_size && VALID_SIZES.includes(locked_size) ? locked_size : null;
        const lockedBackgroundVal = locked_background && VALID_BACKGROUNDS.includes(locked_background) ? locked_background : null;
        const maxUsesVal = max_uses ? parseInt(max_uses, 10) : null;
        const expiresAtVal = expires_at ? expires_at : null;

        const result = await env.DB.prepare(`
            INSERT INTO Coupons (code, discount_type, discount_value, max_uses, expires_at, notes, locked_style, locked_size, locked_background)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            RETURNING *
        `).bind(
            cleanCode,
            discount_type,
            ['percentage', 'amount'].includes(discount_type) ? parseFloat(discount_value) : null,
            maxUsesVal,
            expiresAtVal,
            notes?.trim() || null,
            lockedStyleVal,
            lockedSizeVal,
            lockedBackgroundVal
        ).first();

        return new Response(JSON.stringify({ success: true, coupon: result }), {
            status: 201,
            headers: { 'Content-Type': 'application/json' }
        });
    } catch (err) {
        if (err.message?.includes('UNIQUE')) {
            return new Response(JSON.stringify({ error: 'A coupon with that code already exists.' }), {
                status: 409, headers: { 'Content-Type': 'application/json' }
            });
        }
        return new Response(JSON.stringify({ error: err.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' }
        });
    }
}

/**
 * PATCH /api/coupons?id=<id> — Admin only
 * Update a coupon's active state or notes.
 * Body: { active?, notes? }
 *
 * Dynamic update — any subset of fields can be sent. Builds a SQL SET clause
 * from whatever's present in the body. Same pattern as commissions PATCH.
 */
export async function onRequestPatch({ request, env }) {
    try {
        const auth = await checkAdminPasscode(request, env);
        if (!auth.authorized) return auth.response;

        const url = new URL(request.url);
        const id = url.searchParams.get('id');
        if (!id) {
            return new Response(JSON.stringify({ error: 'Coupon ID is required.' }), {
                status: 400, headers: { 'Content-Type': 'application/json' }
            });
        }

        const body = await request.json();
        const updates = [];
        const values = [];

        if (body.active !== undefined) {
            updates.push('active = ?');
            values.push(body.active ? 1 : 0);
        }
        if (body.notes !== undefined) {
            updates.push('notes = ?');
            values.push(body.notes?.trim() || null);
        }
        if (body.code !== undefined) {
            const cleanCode = body.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
            if (cleanCode.length < 2 || cleanCode.length > 32) {
                return new Response(JSON.stringify({ error: 'Code must be 2–32 alphanumeric characters.' }), {
                    status: 400, headers: { 'Content-Type': 'application/json' }
                });
            }
            updates.push('code = ?');
            values.push(cleanCode);
        }
        if (body.discount_type !== undefined) {
            if (!['percentage', 'amount', 'free'].includes(body.discount_type)) {
                return new Response(JSON.stringify({ error: 'Invalid discount_type.' }), {
                    status: 400, headers: { 'Content-Type': 'application/json' }
                });
            }
            updates.push('discount_type = ?');
            values.push(body.discount_type);
        }
        if (body.discount_value !== undefined) {
            updates.push('discount_value = ?');
            values.push(body.discount_value !== null && body.discount_value !== '' ? parseFloat(body.discount_value) : null);
        }
        if (body.max_uses !== undefined) {
            updates.push('max_uses = ?');
            values.push(body.max_uses !== null && body.max_uses !== '' ? parseInt(body.max_uses, 10) : null);
        }
        if (body.expires_at !== undefined) {
            updates.push('expires_at = ?');
            values.push(body.expires_at || null);
        }
        if (body.locked_style !== undefined) {
            const VALID_STYLES = ['lineart', 'flat_color', 'full_render'];
            updates.push('locked_style = ?');
            values.push(body.locked_style && VALID_STYLES.includes(body.locked_style) ? body.locked_style : null);
        }
        if (body.locked_size !== undefined) {
            const VALID_SIZES = ['bust', 'halfbody', 'fullbody', 'standard_ref_sheet', 'custom_ref_sheet', 'multiple_characters'];
            updates.push('locked_size = ?');
            values.push(body.locked_size && VALID_SIZES.includes(body.locked_size) ? body.locked_size : null);
        }
        if (body.locked_background !== undefined) {
            const VALID_BACKGROUNDS = ['transparent', 'flat_color', 'detailed'];
            updates.push('locked_background = ?');
            values.push(body.locked_background && VALID_BACKGROUNDS.includes(body.locked_background) ? body.locked_background : null);
        }

        if (updates.length === 0) {
            return new Response(JSON.stringify({ error: 'Nothing to update.' }), {
                status: 400, headers: { 'Content-Type': 'application/json' }
            });
        }

        values.push(id);
        const result = await env.DB.prepare(
            `UPDATE Coupons SET ${updates.join(', ')} WHERE id = ? RETURNING *`
        ).bind(...values).first();

        if (!result) {
            return new Response(JSON.stringify({ error: 'Coupon not found.' }), {
                status: 404, headers: { 'Content-Type': 'application/json' }
            });
        }

        return new Response(JSON.stringify({ success: true, coupon: result }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        });
    } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' }
        });
    }
}

/**
 * DELETE /api/coupons?id=<id> — Admin only
 * Permanently delete a coupon and its redemption history.
 *
 * The schema's ON DELETE CASCADE on CouponRedemptions removes redemption
 * rows automatically. Linked Commissions keep their `coupon_code` string —
 * just the FK is nulled. So no historical records are lost.
 */
export async function onRequestDelete({ request, env }) {
    try {
        const auth = await checkAdminPasscode(request, env);
        if (!auth.authorized) return auth.response;

        const url = new URL(request.url);
        const id = url.searchParams.get('id');
        if (!id) {
            return new Response(JSON.stringify({ error: 'Coupon ID is required.' }), {
                status: 400, headers: { 'Content-Type': 'application/json' }
            });
        }

        const result = await env.DB.prepare(
            'DELETE FROM Coupons WHERE id = ? RETURNING id'
        ).bind(id).first();

        if (!result) {
            return new Response(JSON.stringify({ error: 'Coupon not found.' }), {
                status: 404, headers: { 'Content-Type': 'application/json' }
            });
        }

        return new Response(JSON.stringify({ success: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        });
    } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' }
        });
    }
}
