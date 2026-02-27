export async function onRequestGet(context) {
    const { env, params } = context;
    const pathArray = params.path;

    if (!pathArray || pathArray.length === 0) {
        return new Response('Missing path', { status: 400 });
    }

    // [[path]] captures an array for nested dynamic segments in Cloudflare
    const filename = Array.isArray(pathArray) ? pathArray.join('/') : pathArray;

    try {
        const object = await env.MEDIA_BUCKET.get(filename);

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
