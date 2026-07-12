import { checkRateLimit, recordFailedAttempt, clearFailedAttempts, checkAdminPasscode } from './auth';

const MAX_PREVIEW_SIZE = 12 * 1024 * 1024;
const MAX_ORIGINAL_SIZE = 40 * 1024 * 1024;
const MAX_COMBINED_SIZE = 48 * 1024 * 1024;
const ALLOWED_PREVIEW_TYPES = new Set(['image/webp', 'image/png', 'image/jpeg']);

function encodeR2Key(key) {
    return key.split('/').map(seg => encodeURIComponent(seg)).join('/');
}

function normaliseKey(key) {
    if (key?.startsWith('/assets/watermarked/')) {
        return key.replace('/assets/watermarked/', '');
    }
    return key;
}

function parseArray(value) {
    try {
        const parsed = value ? JSON.parse(value) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

export async function onRequestGet(context) {
    const { env, request } = context;

    try {
        const includeAll = new URL(request.url).searchParams.get('all') === 'true';
        if (includeAll) {
            const auth = await checkAdminPasscode(request, env);
            if (!auth.authorized) return auth.response;
        }

        const query = includeAll
            ? 'SELECT * FROM Artworks ORDER BY id DESC'
            : `SELECT * FROM Artworks WHERE status = 'published' ORDER BY id DESC`;
        const { results } = await env.DB.prepare(query).all();

        const artworks = results.map(art => {
            const r2Key = normaliseKey(art.filename);
            const publicArtwork = {
                id: art.id,
                display_caption: art.display_caption || '',
                tags: parseArray(art.tags),
                url: `/api/image/${encodeR2Key(r2Key)}`,
                created_at: art.created_at,
            };

            if (includeAll) {
                return {
                    ...art,
                    tags: publicArtwork.tags,
                    url: publicArtwork.url,
                    layers: parseArray(art.layers_json),
                    original_url: art.original_filename
                    ? `/api/image/${encodeR2Key(art.original_filename)}`
                    : null,
                };
            }
            return publicArtwork;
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

        const artwork = await env.DB.prepare('SELECT * FROM Artworks WHERE id = ?').bind(id).first();
        if (!artwork) {
            return new Response(JSON.stringify({ error: 'Artwork not found' }), { status: 404 });
        }

        // Delete DB record first
        await env.DB.prepare('DELETE FROM Artworks WHERE id = ?').bind(id).run();

        // Delete watermarked copy from R2
        await env.MEDIA_BUCKET.delete(normaliseKey(artwork.filename));

        // Delete original from R2 if it exists
        if (artwork.original_filename) {
            await env.MEDIA_BUCKET.delete(artwork.original_filename);
        }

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

        const contentType = request.headers.get('content-type') || '';

        // ── Image replacement (multipart) ──────────────────────────────────────
        if (contentType.includes('multipart/form-data')) {
            const formData = await request.formData();
            const file     = formData.get('image');    // watermarked
            const original = formData.get('original'); // raw original

            if (!file) {
                return new Response(JSON.stringify({ error: 'No image provided' }), { status: 400 });
            }
            if (file.size > MAX_PREVIEW_SIZE || !ALLOWED_PREVIEW_TYPES.has(file.type)) {
                return new Response(JSON.stringify({ error: 'Preview must be WebP, PNG, or JPEG and no larger than 12 MB' }), { status: 413 });
            }
            if (original && (original.size > MAX_ORIGINAL_SIZE || file.size + original.size > MAX_COMBINED_SIZE)) {
                return new Response(JSON.stringify({ error: 'Original must be 40 MB or smaller and the combined upload no larger than 48 MB' }), { status: 413 });
            }

            const existing = await env.DB.prepare('SELECT * FROM Artworks WHERE id = ?').bind(id).first();
            if (!existing) {
                return new Response(JSON.stringify({ error: 'Artwork not found' }), { status: 404 });
            }

            // Derive new keys from the existing filename's year folder
            const existingKey = normaliseKey(existing.filename);
            const yearFolder  = existingKey.split('/')[0] || new Date().getFullYear().toString();
            const stamp       = Date.now();
            const safeName    = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
            const newFilename = `${yearFolder}/${stamp}-${safeName}`;

            let newOriginalFilename = existing.original_filename;
            const uploadedKeys = [];
            try {
                await env.MEDIA_BUCKET.put(newFilename, await file.arrayBuffer(), {
                    httpMetadata: { contentType: file.type }
                });
                uploadedKeys.push(newFilename);

                if (original && original.size > 0) {
                    const origSafeName = original.name.replace(/[^a-zA-Z0-9.-]/g, '_');
                    newOriginalFilename = `originals/${yearFolder}/${stamp}-${origSafeName}`;
                    await env.MEDIA_BUCKET.put(newOriginalFilename, await original.arrayBuffer(), {
                        httpMetadata: {
                            contentType: original.type || 'application/octet-stream',
                            contentDisposition: `attachment; filename="${origSafeName}"`,
                        }
                    });
                    uploadedKeys.push(newOriginalFilename);
                }

                const result = await env.DB.prepare(
                    'UPDATE Artworks SET filename = ?, original_filename = ? WHERE id = ? RETURNING *'
                ).bind(newFilename, newOriginalFilename, id).first();

                await env.MEDIA_BUCKET.delete(existingKey).catch(() => {});
                if (original && existing.original_filename && existing.original_filename !== newOriginalFilename) {
                    await env.MEDIA_BUCKET.delete(existing.original_filename).catch(() => {});
                }

                return new Response(JSON.stringify({ success: true, artwork: result }), {
                    headers: { 'Content-Type': 'application/json' },
                    status: 200
                });
            } catch (error) {
                await Promise.all(uploadedKeys.map(key => env.MEDIA_BUCKET.delete(key).catch(() => {})));
                throw error;
            }
        }

        // ── Metadata / publication update (JSON) ───────────────────────────────
        const body = await request.json();
        const existing = await env.DB.prepare('SELECT * FROM Artworks WHERE id = ?').bind(id).first();
        if (!existing) {
            return new Response(JSON.stringify({ error: 'Artwork not found' }), { status: 404 });
        }

        const status = body.status ?? existing.status;
        if (!['draft', 'published'].includes(status)) {
            return new Response(JSON.stringify({ error: 'Status must be draft or published' }), { status: 400 });
        }
        if (body.tags !== undefined && (!Array.isArray(body.tags) || !body.tags.every(tag => typeof tag === 'string'))) {
            return new Response(JSON.stringify({ error: 'Tags must be an array of strings' }), { status: 400 });
        }

        const publishedAt = status === 'published'
            ? (existing.published_at || new Date().toISOString())
            : null;
        const result = await env.DB.prepare(
            `UPDATE Artworks
             SET caption = ?, display_caption = ?, tags = ?, status = ?, published_at = ?
             WHERE id = ? RETURNING *`
        ).bind(
            (body.caption ?? existing.caption ?? '').toString().slice(0, 250),
            (body.display_caption ?? existing.display_caption ?? '').toString().slice(0, 2000),
            body.tags === undefined ? existing.tags : JSON.stringify(body.tags.slice(0, 100)),
            status,
            publishedAt,
            id,
        ).first();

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
