/**
 * GET /api/queue — Public
 * List active and completed commissions for the public queue.
 * Only exposes safe fields: id, name, commission_type, status, created_at, updated_at.
 * Excludes 'declined' commissions (private rejections).
 */
export async function onRequestGet({ request, env }) {
    try {
        const query = `
            SELECT id, name, commission_type, commission_style, status, created_at, updated_at, finished_at
            FROM Commissions
            WHERE status IN (
                'pending', 'accepted', 'in_progress',
                'sketching', 'w_sketch', 'lining', 'w_lining',
                'coloring', 'w_coloring', 'rendering', 'w_rendering',
                'completed', 'finished'
            )
            AND deleted_at IS NULL
            ORDER BY created_at ASC
        `;

        const stmt = env.DB.prepare(query);
        const { results } = await stmt.all();

        return new Response(JSON.stringify(results), {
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
