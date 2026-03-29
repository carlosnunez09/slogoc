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

        if (object === null) {
            const webpKey = decodedKey.replace(/\.[^.]+$/, '') + '.webp';
            if (webpKey !== decodedKey) {
                object = await env.MEDIA_BUCKET.get(webpKey);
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

