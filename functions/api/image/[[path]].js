import { checkAdminPasscode } from '../auth';

export async function onRequestGet(context) {
    const { env, params, request } = context;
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
        let resolvedKey = decodedKey;

        // Fallback to raw key in case Pages already decoded the segments
        if (object === null && rawKey !== decodedKey) {
            object = await env.MEDIA_BUCKET.get(rawKey);
            if (object !== null) resolvedKey = rawKey;
        }

        // If exact key not found, try swapping extension to .webp
        if (object === null) {
            const webpKey = decodedKey.replace(/\.[^.]+$/, '') + '.webp';
            if (webpKey !== decodedKey) {
                object = await env.MEDIA_BUCKET.get(webpKey);
                if (object !== null) resolvedKey = webpKey;
            }
        }

        // If .webp was requested but not found, fall back to common source formats
        if (object === null && decodedKey.endsWith('.webp')) {
            const base = decodedKey.slice(0, -5); // strip .webp
            for (const ext of ['.png', '.jpg', '.jpeg']) {
                object = await env.MEDIA_BUCKET.get(base + ext);
                if (object !== null) {
                    resolvedKey = base + ext;
                    break;
                }
            }
        }

        if (object === null) {
            return new Response('Not Found', { status: 404 });
        }

        const artwork = await env.DB.prepare(
            'SELECT status FROM Artworks WHERE filename = ? OR filename = ? LIMIT 1'
        ).bind(resolvedKey, `/assets/watermarked/${resolvedKey}`).first();
        // Default deny: only a database row explicitly marked published is public.
        // Originals, commission references, drafts, and orphaned R2 objects all
        // require admin authentication.
        const isProtected = artwork?.status !== 'published';
        if (isProtected) {
            const auth = await checkAdminPasscode(request, env);
            if (!auth.authorized) return auth.response;
        }

        const headers = new Headers();
        object.writeHttpMetadata(headers);
        headers.set('etag', object.httpEtag);
        headers.set('X-Content-Type-Options', 'nosniff');
        headers.set(
            'Cache-Control',
            isProtected ? 'private, no-store' : 'public, max-age=31536000, immutable',
        );

        return new Response(object.body, { headers });
    } catch (e) {
        console.error('Image serve error:', e.message);
        return new Response('Internal Server Error', { status: 500 });
    }
}

