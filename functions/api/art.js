// ═══════════════════════════════════════════════════════════════════════════
// /api/art — public list (GET) + admin delete/replace (DELETE/PATCH).
// ═══════════════════════════════════════════════════════════════════════════
//
// GET   → returns every artwork from D1 + their R2 image URLs.
// DELETE → removes one artwork (DB row + R2 objects).
// PATCH → either updates metadata (caption/tags) or replaces the image entirely.
//
// All admin operations gated by `x-admin-passcode` + KV rate limit.

import { checkRateLimit, recordFailedAttempt, clearFailedAttempts } from './auth';
/// SUGGESTION: this file uses the low-level rate-limit primitives. Migrate to
/// the higher-level `checkAdminPasscode` (also in ./auth) to collapse the
/// repeated ~15-line auth block at the top of each handler.

// URL-encode each path segment but not the slashes between them.
// Needed because R2 keys can contain spaces or special chars that break the
// browser's URL parser if shoved raw into an <img src>.
function encodeR2Key(key) {
    return key.split('/').map(seg => encodeURIComponent(seg)).join('/');
}

// Legacy migration: old artworks were stored under /assets/watermarked/ before
// the R2 move. Strip that prefix so the URL points at the bucket root.
function normaliseKey(key) {
    if (key?.startsWith('/assets/watermarked/')) {
        return key.replace('/assets/watermarked/', '');
    }
    return key;
}

// Public: list every artwork. No auth.
// Returns each row enriched with absolute URLs for the watermarked image,
// thumbnail, and (if present) original — so the frontend doesn't need to
// know about /api/image/ key formatting.
export async function onRequestGet(context) {
    const { env } = context;

    try {
        const { results } = await env.DB.prepare('SELECT * FROM Artworks ORDER BY id DESC').all();

        const artworks = results.map(art => {
            const r2Key = normaliseKey(art.filename);
            const original_url   = art.original_filename
                ? `/api/image/${encodeR2Key(art.original_filename)}`
                : null;
            const thumbnail_url  = art.thumbnail_filename
                ? `/api/image/${encodeR2Key(art.thumbnail_filename)}`
                : null;

            return {
                ...art,
                tags: art.tags ? JSON.parse(art.tags) : [],
                url: `/api/image/${encodeR2Key(r2Key)}`,
                thumbnail_url,
                thumbnail_width:  art.thumbnail_width  || null,
                thumbnail_height: art.thumbnail_height || null,
                original_url,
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

// Admin: hard-delete an artwork. Removes the DB row and all R2 objects
// associated with it (watermarked copy, thumbnail, original if present).
// No soft-delete here — deletes are permanent and not recoverable.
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
        // Why first: if R2 deletes fail mid-way, at least the gallery won't
        // try to render an artwork whose files are partially gone.
        await env.DB.prepare('DELETE FROM Artworks WHERE id = ?').bind(id).run();

        // Delete watermarked copy from R2
        /// SUGGESTION: the three R2 deletes below run sequentially but are
        /// independent — wrap in Promise.all to do them in one network round-trip.
        await env.MEDIA_BUCKET.delete(normaliseKey(artwork.filename));

        // Delete thumbnail from R2 if it exists
        if (artwork.thumbnail_filename) {
            await env.MEDIA_BUCKET.delete(artwork.thumbnail_filename);
        }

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

// Admin: PATCH /api/art?id=N — either metadata update OR full image replace.
//
// Two modes detected from Content-Type:
//   - JSON     → just update caption / display_caption / tags
//   - multipart → also upload new image/thumbnail/original and delete the old R2 objects
//
// Image replace keeps the original year-folder R2 path so external links
// stay valid (e.g. embeds pointing at a specific filename).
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
            const formData  = await request.formData();
            const file      = formData.get('image');     // watermarked
            const thumbnail = formData.get('thumbnail'); // resized thumbnail
            const original  = formData.get('original'); // raw original
            const thumbnail_width  = parseInt(formData.get('thumbnail_width')  || '0', 10) || null;
            const thumbnail_height = parseInt(formData.get('thumbnail_height') || '0', 10) || null;

            if (!file) {
                return new Response(JSON.stringify({ error: 'No image provided' }), { status: 400 });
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

            // Upload new watermarked copy
            await env.MEDIA_BUCKET.put(newFilename, await file.arrayBuffer(), {
                httpMetadata: { contentType: file.type }
            });

            // Upload new thumbnail if provided
            let newThumbnailFilename = null;
            if (thumbnail && thumbnail.size > 0) {
                const thumbSafeName    = thumbnail.name.replace(/[^a-zA-Z0-9.-]/g, '_');
                newThumbnailFilename   = `thumbnails/${yearFolder}/${stamp}-${thumbSafeName}`;
                await env.MEDIA_BUCKET.put(newThumbnailFilename, await thumbnail.arrayBuffer(), {
                    httpMetadata: { contentType: 'image/webp' }
                });
            }

            // Upload new original if provided
            let newOriginalFilename = null;
            if (original && original.size > 0) {
                const origSafeName    = original.name.replace(/[^a-zA-Z0-9.-]/g, '_');
                newOriginalFilename   = `originals/${yearFolder}/${stamp}-${origSafeName}`;
                await env.MEDIA_BUCKET.put(newOriginalFilename, await original.arrayBuffer(), {
                    httpMetadata: { contentType: original.type }
                });
            }

            // Delete old files from R2
            await env.MEDIA_BUCKET.delete(existingKey);
            if (existing.thumbnail_filename) {
                await env.MEDIA_BUCKET.delete(existing.thumbnail_filename);
            }
            if (existing.original_filename) {
                await env.MEDIA_BUCKET.delete(existing.original_filename);
            }

            // Update DB with new filenames and dimensions
            const result = await env.DB.prepare(
                'UPDATE Artworks SET filename = ?, thumbnail_filename = ?, thumbnail_width = ?, thumbnail_height = ?, original_filename = ? WHERE id = ? RETURNING *'
            ).bind(newFilename, newThumbnailFilename, thumbnail_width, thumbnail_height, newOriginalFilename, id).first();

            return new Response(JSON.stringify({ success: true, artwork: result }), {
                headers: { 'Content-Type': 'application/json' },
                status: 200
            });
        }

        // ── Metadata update (JSON) ─────────────────────────────────────────────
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
