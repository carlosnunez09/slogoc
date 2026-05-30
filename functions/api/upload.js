// ═══════════════════════════════════════════════════════════════════════════
// /api/upload — admin POST endpoint for adding new artwork to the gallery.
// ═══════════════════════════════════════════════════════════════════════════
//
// Called by the admin dashboard after the artist clicks "Publish All".
// Receives multipart/form-data with up to three files per artwork:
//   - image     (watermarked watermarked render — what visitors see)
//   - thumbnail (600px-wide WebP for the gallery cards)
//   - original  (unwatermarked source file — never served publicly)
// Plus metadata: caption, display_caption, tags (JSON array), media_type.
//
// All three files go to R2 under year-prefixed paths (e.g. 2026/.../foo.webp).
// The metadata + R2 paths land in the Artworks D1 table.
//
// /// SUGGESTION: the three R2 puts below run sequentially. They're independent
// /// (different keys) so they could run in parallel via Promise.all() — would
// /// roughly halve upload latency for typical 3-file artworks.

import { checkRateLimit, recordFailedAttempt, clearFailedAttempts } from './auth';

export async function onRequestPost({ request, env }) {
    try {
        const rateLimit = await checkRateLimit(request, env);
        if (rateLimit.isBlocked) {
            return new Response(JSON.stringify({ error: `Too many failed attempts. Try again in 15 minutes.` }), { status: 429 });
        }

        const passcode = request.headers.get('x-admin-passcode');
        if (!passcode || passcode !== env.ADMIN_PASSCODE) {
            await recordFailedAttempt(env, rateLimit.kvKey, rateLimit.attempts);
            return new Response(JSON.stringify({ error: 'Unauthorized: Invalid Admin Passcode' }), { status: 401 });
        }

        // Success - clear any previous failed limits
        await clearFailedAttempts(env, rateLimit.kvKey);

        const formData = await request.formData();
        const file      = formData.get('image');      // watermarked copy (or raw GIF/MP4)
        const thumbnail = formData.get('thumbnail');  // 600px-wide WebP thumbnail
        const original  = formData.get('original');   // raw original (optional)
        const thumbnail_width  = parseInt(formData.get('thumbnail_width')  || '0', 10) || null;
        const thumbnail_height = parseInt(formData.get('thumbnail_height') || '0', 10) || null;
        const caption = formData.get('caption') || '';
        const display_caption = formData.get('display_caption') || '';
        const tags = formData.get('tags') || '[]';
        const media_type = formData.get('media_type') || 'image';

        if (!file) {
            return new Response(JSON.stringify({ error: 'No image uploaded' }), { status: 400 });
        }

        // Per-media-type size caps. Video is allowed the most because MP4s
        // are uncompressed; static images should never need more than 20MB.
        const maxSize = media_type === 'video' ? 100 * 1024 * 1024
                      : media_type === 'gif'   ? 30  * 1024 * 1024
                      :                          20  * 1024 * 1024;
        if (file.size > maxSize) {
            const mb = maxSize / 1024 / 1024;
            return new Response(JSON.stringify({ error: `File too large (${mb}MB max for ${media_type})` }), { status: 413 });
        }

        const arrayBuffer = await file.arrayBuffer();
        let tagsArray;
        try {
            tagsArray = JSON.parse(tags);
        } catch {
            return new Response(JSON.stringify({ error: 'Invalid tags format. Expected a JSON array.' }), { status: 400 });
        }

        // Determine which year-folder this art lives under in R2.
        // Default is the current year, but a 4-digit "year tag" overrides it
        // so the artist can backdate uploads to the year the piece was made.
        let yearFolder = new Date().getFullYear().toString();
        const yearMatch = tagsArray.find(t => /^\d{4}$/.test(t));
        if (yearMatch) yearFolder = yearMatch;

        const stamp = Date.now();
        const safeName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
        const filename = `${yearFolder}/${stamp}-${safeName}`;

        // 1. Upload watermarked copy to R2
        await env.MEDIA_BUCKET.put(filename, arrayBuffer, {
            httpMetadata: { contentType: file.type }
        });

        // 2. Upload thumbnail to R2 under thumbnails/
        let thumbnail_filename = null;
        if (thumbnail && thumbnail.size > 0) {
            const thumbSafeName = thumbnail.name.replace(/[^a-zA-Z0-9.-]/g, '_');
            thumbnail_filename = `thumbnails/${yearFolder}/${stamp}-${thumbSafeName}`;
            await env.MEDIA_BUCKET.put(thumbnail_filename, await thumbnail.arrayBuffer(), {
                httpMetadata: { contentType: 'image/webp' }
            });
        }

        // 3. Upload original (if provided) to R2 under originals/
        let original_filename = null;
        if (original && original.size > 0) {
            const origSafeName = original.name.replace(/[^a-zA-Z0-9.-]/g, '_');
            original_filename = `originals/${yearFolder}/${stamp}-${origSafeName}`;
            const origBuffer = await original.arrayBuffer();
            await env.MEDIA_BUCKET.put(original_filename, origBuffer, {
                httpMetadata: { contentType: original.type }
            });
        }

        // 4. Insert into D1 Database
        const result = await env.DB.prepare(
            'INSERT INTO Artworks (filename, thumbnail_filename, thumbnail_width, thumbnail_height, original_filename, caption, display_caption, tags, media_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *'
        ).bind(filename, thumbnail_filename, thumbnail_width, thumbnail_height, original_filename, caption, display_caption, tags, media_type).first();

        return new Response(JSON.stringify(result), {
            headers: { 'Content-Type': 'application/json' },
            status: 201
        });

    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), { status: 500 });
    }
}
