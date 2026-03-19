import { checkRateLimit, recordFailedAttempt, clearFailedAttempts } from './auth';

export async function onRequestGet(context) {
    const { env } = context;

    try {
        const { results } = await env.DB.prepare('SELECT * FROM Artworks ORDER BY id DESC').all();

        // We parse the tags since SQLite stores them as a JSON string
        const artworks = results.map(art => {
            // Check if the filename contains the local folder prefix from the sync script
            let r2Key = art.filename;
            if (r2Key.startsWith('/assets/watermarked/')) {
                r2Key = r2Key.replace('/assets/watermarked/', '');
            }
            // Encode each path segment so spaces become %20 in the URL (e.g. "Rat Practice.png" → "Rat%20Practice.png")
            const encodedKey = r2Key.split('/').map(seg => encodeURIComponent(seg)).join('/');
            return {
                ...art,
                tags: art.tags ? JSON.parse(art.tags) : [],
                url: `/api/image/${encodedKey}`
            };
        });

        return new Response(JSON.stringify(artworks), {
            headers: { 'Content-Type': 'application/json' },
            status: 200
        });
    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), {
            headers: { 'Content-Type': 'application/json' },
            status: 500
        });
    }
}

export async function onRequestDelete({ request, env }) {
    try {
        const rateLimit = await checkRateLimit(request, env);
        if (rateLimit.isBlocked) {
            return new Response(JSON.stringify({ error: 'Too many failed attempts. Try again in 15 minutes.' }), { status: 429 });
        }

        const passcode = request.headers.get('x-admin-passcode');
        if (!passcode || passcode !== env.ADMIN_PASSCODE) {
            await recordFailedAttempt(env, rateLimit.kvKey, rateLimit.attempts);
            return new Response(JSON.stringify({ error: 'Unauthorized: Invalid Admin Passcode' }), { status: 401 });
        }

        await clearFailedAttempts(env, rateLimit.kvKey);

        const url = new URL(request.url);
        const id = url.searchParams.get('id');

        if (!id) {
            return new Response(JSON.stringify({ error: 'ID is required' }), { status: 400 });
        }

        // Look up the artwork to get its filename for R2 deletion
        const artwork = await env.DB.prepare('SELECT * FROM Artworks WHERE id = ?').bind(id).first();
        if (!artwork) {
            return new Response(JSON.stringify({ error: 'Artwork not found' }), { status: 404 });
        }

        // Delete from DB first — if this fails, R2 is still intact
        await env.DB.prepare('DELETE FROM Artworks WHERE id = ?').bind(id).run();

        // Delete from R2 after DB record is gone
        let r2Key = artwork.filename;
        if (r2Key.startsWith('/assets/watermarked/')) {
            r2Key = r2Key.replace('/assets/watermarked/', '');
        }
        await env.MEDIA_BUCKET.delete(r2Key);

        return new Response(JSON.stringify({ success: true }), {
            headers: { 'Content-Type': 'application/json' },
            status: 200
        });
    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), { status: 500 });
    }
}

export async function onRequestPatch({ request, env }) {
    try {
        const rateLimit = await checkRateLimit(request, env);
        if (rateLimit.isBlocked) {
            return new Response(JSON.stringify({ error: 'Too many failed attempts. Try again in 15 minutes.' }), { status: 429 });
        }

        const passcode = request.headers.get('x-admin-passcode');
        if (!passcode || passcode !== env.ADMIN_PASSCODE) {
            await recordFailedAttempt(env, rateLimit.kvKey, rateLimit.attempts);
            return new Response(JSON.stringify({ error: 'Unauthorized: Invalid Admin Passcode' }), { status: 401 });
        }

        await clearFailedAttempts(env, rateLimit.kvKey);

        const url = new URL(request.url);
        const id = url.searchParams.get('id');
        if (!id) {
            return new Response(JSON.stringify({ error: 'ID is required' }), { status: 400 });
        }

        const { caption, display_caption, tags } = await request.json();

        const result = await env.DB.prepare(
            'UPDATE Artworks SET caption = ?, display_caption = ?, tags = ? WHERE id = ? RETURNING *'
        ).bind(caption ?? '', display_caption ?? '', JSON.stringify(tags ?? []), id).first();

        if (!result) {
            return new Response(JSON.stringify({ error: 'Artwork not found' }), { status: 404 });
        }

        return new Response(JSON.stringify({ success: true, artwork: result }), {
            headers: { 'Content-Type': 'application/json' },
            status: 200
        });
    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), { status: 500 });
    }
}
