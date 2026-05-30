// ═══════════════════════════════════════════════════════════════════════════
// /api/image/[filename] — legacy single-segment image route.
// ═══════════════════════════════════════════════════════════════════════════
//
// Older artworks were stored under a flat single-segment key (no year folder).
// The newer route is api/image/[[path]] above; this file is kept around so
// links to old images keep working without a 404.
//
// /// SUGGESTION: if you're confident no old artworks still reference a
// /// non-year-prefixed key, this file can be deleted entirely — the
// /// [[path]] route already handles single-segment cases.

export async function onRequestGet(context) {
    const { env, params } = context;


    //const { filename } = params;

    const filename = Array.isArray(params.filename)
        ? params.filename.join('/')
        : params.filename;



    if (!filename) {
        return new Response('Missing filename', { status: 400 });
    }

    // Prevent path traversal attacks
    if (filename.includes('..') || filename.startsWith('/')) {
        return new Response('Invalid path', { status: 400 });
    }

    try {
        let object = await env.MEDIA_BUCKET.get(filename);

        if (object === null) {
            const webpKey = filename.replace(/\.[^.]+$/, '') + '.webp';
            if (webpKey !== filename) {
                object = await env.MEDIA_BUCKET.get(webpKey);
            }
        }

        if (object === null) {
            return new Response('Image Not Found', { status: 404 });
        }

        const headers = new Headers();
        object.writeHttpMetadata(headers);
        headers.set('etag', object.httpEtag);
        // Cache the image heavily for 1 year
        headers.set('Cache-Control', 'public, max-age=31536000, immutable');

        return new Response(object.body, { headers });
    } catch (e) {
        return new Response(e.message, { status: 500 });
    }
}
