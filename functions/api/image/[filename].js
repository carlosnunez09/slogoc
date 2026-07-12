import { checkAdminPasscode } from '../auth';

export async function onRequestGet(context) {
    const { env, params, request } = context;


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
        let resolvedKey = filename;

        if (object === null) {
            const webpKey = filename.replace(/\.[^.]+$/, '') + '.webp';
            if (webpKey !== filename) {
                object = await env.MEDIA_BUCKET.get(webpKey);
                if (object !== null) resolvedKey = webpKey;
            }
        }

        if (object === null) {
            return new Response('Image Not Found', { status: 404 });
        }

        const artwork = await env.DB.prepare(
            'SELECT status FROM Artworks WHERE filename = ? OR filename = ? LIMIT 1'
        ).bind(resolvedKey, `/assets/watermarked/${resolvedKey}`).first();
        const isProtected = artwork?.status === 'draft';
        if (isProtected) {
            const auth = await checkAdminPasscode(request, env);
            if (!auth.authorized) return auth.response;
        }

        const headers = new Headers();
        object.writeHttpMetadata(headers);
        headers.set('etag', object.httpEtag);
        headers.set('X-Content-Type-Options', 'nosniff');
        headers.set('Cache-Control', isProtected ? 'private, no-store' : 'public, max-age=31536000, immutable');

        return new Response(object.body, { headers });
    } catch (e) {
        return new Response(e.message, { status: 500 });
    }
}
