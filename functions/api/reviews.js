// ═══════════════════════════════════════════════════════════════════════════
// /api/reviews — list / approve / delete client reviews.
// ═══════════════════════════════════════════════════════════════════════════
//
// Reviews start in 'pending' status when submitted via /api/reviews/submit
// and must be admin-approved before appearing on the public queue. The
// admin tab pulls full data (including pending + private_feedback) via
// ?all=true; the public list returns only approved reviews and omits the
// `private_feedback` column entirely.

import { checkAdminPasscode } from './auth';

/**
 * GET /api/reviews
 * Public — returns all approved reviews (with commission_id for QueueTab matching).
 *
 * GET /api/reviews?all=true  (admin passcode required)
 * Returns all reviews including pending, private_feedback, and client name.
 *
 * PATCH /api/reviews?id=<id>  (admin passcode required)
 * Body: { status: "approved" } or { deleted: true }
 *
 * Note: there's no "reject" status — the admin either approves or deletes.
 * Approved reviews become public; deleted reviews leave the row gone.
 */

export async function onRequestGet({ request, env }) {
    try {
        const url = new URL(request.url);
        const all = url.searchParams.get('all') === 'true';

        if (all) {
            const auth = await checkAdminPasscode(request, env);
            if (!auth.authorized) return auth.response;

            const { results } = await env.DB.prepare(`
                SELECT r.id, r.commission_id, r.nickname,
                       r.overall_rating, r.communication_rating, r.turnaround_rating, r.cost_rating,
                       r.review_text, r.private_feedback, r.status, r.created_at,
                       c.commission_type, c.name AS client_name
                FROM Reviews r
                JOIN Commissions c ON c.id = r.commission_id
                ORDER BY r.created_at DESC
            `).all();

            return new Response(JSON.stringify(results), {
                status: 200, headers: { 'Content-Type': 'application/json' }
            });
        }

        // Public: approved reviews only, no private fields
        const { results } = await env.DB.prepare(`
            SELECT id, commission_id, nickname,
                   overall_rating, communication_rating, turnaround_rating, cost_rating,
                   review_text, created_at
            FROM Reviews
            WHERE status = 'approved'
            ORDER BY created_at DESC
        `).all();

        return new Response(JSON.stringify(results), {
            status: 200, headers: { 'Content-Type': 'application/json' }
        });

    } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), {
            status: 500, headers: { 'Content-Type': 'application/json' }
        });
    }
}

export async function onRequestPatch({ request, env }) {
    try {
        const auth = await checkAdminPasscode(request, env);
        if (!auth.authorized) return auth.response;

        const url = new URL(request.url);
        const id = url.searchParams.get('id');
        if (!id) {
            return new Response(JSON.stringify({ error: 'Missing id parameter.' }), {
                status: 400, headers: { 'Content-Type': 'application/json' }
            });
        }

        const body = await request.json();

        if (body.deleted === true) {
            const result = await env.DB.prepare(
                'DELETE FROM Reviews WHERE id = ? RETURNING id'
            ).bind(id).first();

            if (!result) {
                return new Response(JSON.stringify({ error: 'Review not found.' }), {
                    status: 404, headers: { 'Content-Type': 'application/json' }
                });
            }
            return new Response(JSON.stringify({ success: true }), {
                status: 200, headers: { 'Content-Type': 'application/json' }
            });
        }

        if (body.status === 'approved') {
            const result = await env.DB.prepare(
                "UPDATE Reviews SET status = 'approved' WHERE id = ? RETURNING id"
            ).bind(id).first();

            if (!result) {
                return new Response(JSON.stringify({ error: 'Review not found.' }), {
                    status: 404, headers: { 'Content-Type': 'application/json' }
                });
            }
            return new Response(JSON.stringify({ success: true }), {
                status: 200, headers: { 'Content-Type': 'application/json' }
            });
        }

        return new Response(JSON.stringify({ error: 'Provide { status: "approved" } or { deleted: true }.' }), {
            status: 400, headers: { 'Content-Type': 'application/json' }
        });

    } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), {
            status: 500, headers: { 'Content-Type': 'application/json' }
        });
    }
}
