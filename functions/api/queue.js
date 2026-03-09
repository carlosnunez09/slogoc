/**
 * GET /api/queue — Public
 * List all active commissions. 
 * Only exposes safe fields: id, name, commission_type, status, created_at.
 * Excludes 'completed' and 'declined' commissions.
 */
export async function onRequestGet({ request, env }) {
    try {
        // Query only for active statuses to prevent exposing denied/done commissions
        const query = `
            SELECT id, name, commission_type, status, created_at 
            FROM Commissions 
            WHERE status IN ('pending', 'accepted', 'in_progress')
            ORDER BY created_at DESC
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
