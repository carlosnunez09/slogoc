export async function onRequestGet(context) {
    const { env, params } = context;
    // [[path]] is an array of path segments in Pages Functions
    const pathArray = params.path;

    if (!pathArray || pathArray.length === 0) {
        return new Response('Missing filename', { status: 400 });
    }

    const filename = pathArray.join('/');

    // Prevent path traversal attacks
    if (filename.includes('..') || filename.startsWith('/')) {
        return new Response('Invalid path', { status: 400 });
    }

    try {
        const object = await env.MEDIA_BUCKET.get(filename);

        if (object === null) {
            return new Response('Image Not Found: ' + filename, { status: 404 });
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
