// ═══════════════════════════════════════════════════════════════════════════
// /api/image/[[path]] — the R2 image-serving proxy.
// ═══════════════════════════════════════════════════════════════════════════
//
// Cloudflare Pages routes any URL like /api/image/2026/foo.webp through this
// file, with params.path = ['2026', 'foo.webp']. We look up that key in the
// MEDIA_BUCKET R2 bucket and stream it back with aggressive cache headers.
//
// Fallbacks (in order):
//   1. Look up the exact decoded key      ("2026/Rat Practice.png")
//   2. Try the raw, still-encoded key      ("2026/Rat%20Practice.png")
//   3. Swap the extension to .webp        (handles legacy art served pre-migration)
//   4. If .webp is requested, try .png/.jpg/.jpeg under the same name
//
// Caching: 1 year immutable. Filenames include a timestamp so any new upload
// gets a fresh URL — no need to manually bust.

export async function onRequestGet(context) {
    const { env, params } = context;
    // [[path]] is an array of path segments in Pages Functions
    const pathArray = params.path;

    if (!pathArray || pathArray.length === 0) {
        return new Response('Missing filename', { status: 400 });
    }

    // Try decoded key first (handles %20 spaces etc.), then raw key as fallback
    const decodedKey = pathArray.map(seg => decodeURIComponent(seg)).join('/');
    const rawKey = pathArray.join('/');

    // Prevent path traversal attacks
    if (decodedKey.includes('..') || decodedKey.startsWith('/')) {
        return new Response('Invalid path', { status: 400 });
    }

    try {
        // First try decoded (e.g. "2025/Rat Practice.png")
        let object = await env.MEDIA_BUCKET.get(decodedKey);

        // Fallback to raw key in case Pages already decoded the segments
        if (object === null && rawKey !== decodedKey) {
            object = await env.MEDIA_BUCKET.get(rawKey);
        }

        // If exact key not found, try swapping extension to .webp
        if (object === null) {
            const webpKey = decodedKey.replace(/\.[^.]+$/, '') + '.webp';
            if (webpKey !== decodedKey) {
                object = await env.MEDIA_BUCKET.get(webpKey);
            }
        }

        // If .webp was requested but not found, fall back to common source formats
        if (object === null && decodedKey.endsWith('.webp')) {
            const base = decodedKey.slice(0, -5); // strip .webp
            for (const ext of ['.png', '.jpg', '.jpeg']) {
                object = await env.MEDIA_BUCKET.get(base + ext);
                if (object !== null) break;
            }
        }

        if (object === null) {
            return new Response('Not Found', { status: 404 });
        }

        const headers = new Headers();
        object.writeHttpMetadata(headers);
        headers.set('etag', object.httpEtag);
        // Cache the image heavily for 1 year
        headers.set('Cache-Control', 'public, max-age=31536000, immutable');

        return new Response(object.body, { headers });
    } catch (e) {
        console.error('Image serve error:', e.message);
        return new Response('Internal Server Error', { status: 500 });
    }
}

