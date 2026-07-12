import { checkAdminPasscode } from './auth';

const MAX_PREVIEW_SIZE = 12 * 1024 * 1024;
const MAX_ORIGINAL_SIZE = 40 * 1024 * 1024;
const MAX_COMBINED_SIZE = 48 * 1024 * 1024;
const ALLOWED_PREVIEW_TYPES = new Set(['image/webp', 'image/png', 'image/jpeg']);
const ALLOWED_STATUSES = new Set(['draft', 'published']);

function json(data, status = 200) {
    return new Response(JSON.stringify(data), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });
}

export async function onRequestPost({ request, env }) {
    const uploadedKeys = [];
    try {
        const auth = await checkAdminPasscode(request, env);
        if (!auth.authorized) return auth.response;

        const formData = await request.formData();
        const file = formData.get('image');         // watermarked copy
        const original = formData.get('original');  // raw original (optional)
        const caption = formData.get('caption') || '';
        const display_caption = formData.get('display_caption') || '';
        const tags = formData.get('tags') || '[]';
        const status = formData.get('status') || 'draft';
        const layersJson = formData.get('layers_json') || '[]';

        if (!file || typeof file.arrayBuffer !== 'function') return json({ error: 'No image preview uploaded' }, 400);
        if (file.size > MAX_PREVIEW_SIZE) return json({ error: 'Preview is too large (12 MB max)' }, 413);
        if (!ALLOWED_PREVIEW_TYPES.has(file.type)) return json({ error: 'Preview must be WebP, PNG, or JPEG' }, 415);
        if (!ALLOWED_STATUSES.has(status)) return json({ error: 'Status must be draft or published' }, 400);
        if (original && original.size > MAX_ORIGINAL_SIZE) return json({ error: 'Original is too large (40 MB max)' }, 413);
        if (file.size + (original?.size || 0) > MAX_COMBINED_SIZE) {
            return json({ error: 'Combined preview and original must be 48 MB or smaller' }, 413);
        }

        let tagsArray, layers;
        try {
            tagsArray = JSON.parse(tags);
            layers = JSON.parse(layersJson);
        } catch {
            return json({ error: 'Tags and layers must be valid JSON arrays' }, 400);
        }
        if (!Array.isArray(tagsArray) || !tagsArray.every(tag => typeof tag === 'string')) {
            return json({ error: 'Invalid tags format. Expected an array of strings.' }, 400);
        }
        if (!Array.isArray(layers) || layers.length > 2000) {
            return json({ error: 'Invalid or overly large PSD layer manifest.' }, 400);
        }

        let yearFolder = new Date().getFullYear().toString();
        const yearMatch = tagsArray.find(t => /^\d{4}$/.test(t));
        if (yearMatch) yearFolder = yearMatch;

        const stamp = Date.now();
        const safeName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
        const filename = `${yearFolder}/${stamp}-${safeName}`;

        await env.MEDIA_BUCKET.put(filename, await file.arrayBuffer(), {
            httpMetadata: { contentType: file.type }
        });
        uploadedKeys.push(filename);

        let original_filename = null;
        if (original && original.size > 0) {
            const origSafeName = original.name.replace(/[^a-zA-Z0-9.-]/g, '_');
            original_filename = `originals/${yearFolder}/${stamp}-${origSafeName}`;
            await env.MEDIA_BUCKET.put(original_filename, await original.arrayBuffer(), {
                httpMetadata: {
                    contentType: original.type || 'application/octet-stream',
                    contentDisposition: `attachment; filename="${origSafeName}"`,
                }
            });
            uploadedKeys.push(original_filename);
        }

        const result = await env.DB.prepare(
            `INSERT INTO Artworks
                (filename, original_filename, caption, display_caption, tags, status, layers_json, published_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, CASE WHEN ? = 'published' THEN CURRENT_TIMESTAMP ELSE NULL END)
             RETURNING *`
        ).bind(
            filename,
            original_filename,
            caption.toString().slice(0, 250),
            display_caption.toString().slice(0, 2000),
            JSON.stringify(tagsArray.slice(0, 100)),
            status,
            JSON.stringify(layers),
            status,
        ).first();

        return json(result, 201);

    } catch (error) {
        await Promise.all(uploadedKeys.map(key => env.MEDIA_BUCKET.delete(key).catch(() => {})));
        return json({ error: error.message }, 500);
    }
}
