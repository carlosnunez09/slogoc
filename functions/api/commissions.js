import { checkAdminPasscode } from './auth';

/**
 * POST /api/commissions — Public (rate-limited)
 * Submit a new commission request.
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

        const body = await request.json();
        const { name, email, discord, commission_type, description, reference_urls, budget, website } = body;

        // --- Honeypot check: if 'website' field is filled, silently reject ---
        if (website) {
            // Return fake success to not tip off bots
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

        // Basic email format check
        if (!email.includes('@') || !email.includes('.')) {
            return new Response(JSON.stringify({
                error: 'Please provide a valid email address.'
            }), { status: 400, headers: { 'Content-Type': 'application/json' } });
        }

        // --- Insert into D1 ---
        const result = await env.DB.prepare(
            `INSERT INTO Commissions (name, email, discord, commission_type, description, reference_urls, budget, ip_address)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(
            name,
            email,
            discord || null,
            commission_type,
            description,
            reference_urls ? JSON.stringify(reference_urls) : null,
            budget || null,
            ip
        ).run();

        // --- Increment rate limit counter (1 hour TTL) ---
        await env.RATE_LIMITS.put(rateLimitKey, (submissions + 1).toString(), { expirationTtl: 3600 });

        return new Response(JSON.stringify({
            success: true,
            id: result.meta.last_row_id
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
 */
export async function onRequestGet({ request, env }) {
    try {
        const auth = await checkAdminPasscode(request, env);
        if (!auth.authorized) return auth.response;

        const url = new URL(request.url);
        const statusFilter = url.searchParams.get('status');

        let query;
        let params = [];

        if (statusFilter) {
            query = 'SELECT * FROM Commissions WHERE status = ? ORDER BY created_at DESC';
            params = [statusFilter];
        } else {
            query = 'SELECT * FROM Commissions ORDER BY created_at DESC';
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
        const { status, admin_notes } = body;

        // Build dynamic update
        const updates = [];
        const values = [];

        if (status !== undefined) {
            const validStatuses = ['pending', 'accepted', 'in_progress', 'completed', 'declined'];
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
