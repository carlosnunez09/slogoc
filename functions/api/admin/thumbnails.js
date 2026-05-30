// ═══════════════════════════════════════════════════════════════════════════
// /api/admin/thumbnails — admin endpoint for replacing an artwork's thumbnail.
// ═══════════════════════════════════════════════════════════════════════════
//
// Called by the AdminDashboard's "Regenerate All Thumbnails" Settings tool.
// The browser does the actual resize+encode work (cheaper than running
// canvas/sharp on a Worker), then ships the resulting WebP here for storage.
//
// On success, the old R2 thumbnail is deleted and the DB row is updated
// to point at the new key. Returns the new public URL so the dashboard
// can update its in-memory artList without a full reload.

import { checkAdminPasscode } from '../auth.js';

// URL-encode each path segment but keep slashes raw — see art.js for context.
function encodeR2Key(key) {
    return key.split('/').map(seg => encodeURIComponent(seg)).join('/');
}

/**
 * POST /api/admin/thumbnails
 * Admin only. Receives a pre-processed thumbnail blob for a given artwork ID,
 * stores it in R2 under thumbnails/, and updates the DB record.
 *
 * FormData fields:
 *   id        — artwork ID (string)
 *   thumbnail — WebP blob
 */
export async function onRequestPost({ request, env }) {
    try {
        const auth = await checkAdminPasscode(request, env);
        if (!auth.authorized) return auth.response;

        const formData = await request.formData();
        const id               = formData.get('id');
        const thumbnail        = formData.get('thumbnail');
        const thumbnail_width  = parseInt(formData.get('thumbnail_width')  || '0', 10) || null;
        const thumbnail_height = parseInt(formData.get('thumbnail_height') || '0', 10) || null;

        if (!id) {
            return new Response(JSON.stringify({ error: 'id is required' }), {
                status: 400, headers: { 'Content-Type': 'application/json' }
            });
        }
        if (!thumbnail || typeof thumbnail === 'string') {
            return new Response(JSON.stringify({ error: 'thumbnail file is required' }), {
                status: 400, headers: { 'Content-Type': 'application/json' }
            });
        }

        // Look up the artwork to get its year folder
        const artwork = await env.DB.prepare(
            'SELECT id, filename, thumbnail_filename FROM Artworks WHERE id = ?'
        ).bind(id).first();

        if (!artwork) {
            return new Response(JSON.stringify({ error: 'Artwork not found' }), {
                status: 404, headers: { 'Content-Type': 'application/json' }
            });
        }

        // Derive year folder from existing filename (e.g. "2026/stamp-name.webp")
        const yearFolder = (artwork.filename || '').split('/')[0] || new Date().getFullYear().toString();
        const stamp      = Date.now();
        const safeName   = thumbnail.name.replace(/[^a-zA-Z0-9.-]/g, '_');
        const newKey     = `thumbnails/${yearFolder}/${stamp}-${safeName}`;

        // Delete old thumbnail from R2 if one existed
        if (artwork.thumbnail_filename) {
            await env.MEDIA_BUCKET.delete(artwork.thumbnail_filename).catch(() => {});
        }

        // Store new thumbnail in R2
        await env.MEDIA_BUCKET.put(newKey, await thumbnail.arrayBuffer(), {
            httpMetadata: { contentType: 'image/webp' }
        });

        // Update DB
        await env.DB.prepare(
            'UPDATE Artworks SET thumbnail_filename = ?, thumbnail_width = ?, thumbnail_height = ? WHERE id = ?'
        ).bind(newKey, thumbnail_width, thumbnail_height, id).run();

        const thumbnail_url = `/api/image/${encodeR2Key(newKey)}`;

        return new Response(JSON.stringify({ success: true, thumbnail_url }), {
            status: 200, headers: { 'Content-Type': 'application/json' }
        });

    } catch (error) {
        console.error('[admin/thumbnails]', error);
        return new Response(JSON.stringify({ error: error.message }), {
            status: 500, headers: { 'Content-Type': 'application/json' }
        });
    }
}
