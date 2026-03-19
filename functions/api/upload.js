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
        const file = formData.get('image');
        const caption = formData.get('caption') || '';
        const display_caption = formData.get('display_caption') || '';
        const tags = formData.get('tags') || '[]'; // JSON array string

        if (!file) {
            return new Response(JSON.stringify({ error: 'No image uploaded' }), { status: 400 });
        }

        if (file.size > 20 * 1024 * 1024) { // 20MB limit
            return new Response(JSON.stringify({ error: 'File too large (20MB max)' }), { status: 413 });
        }

        const arrayBuffer = await file.arrayBuffer();
        let tagsArray;
        try {
            tagsArray = JSON.parse(tags);
        } catch {
            return new Response(JSON.stringify({ error: 'Invalid tags format. Expected a JSON array.' }), { status: 400 });
        }

        // Find a year tag (e.g. "2024", "2025") to use as the folder path
        let yearFolder = new Date().getFullYear().toString(); // Default to current year
        const yearMatch = tagsArray.find(t => /^\d{4}$/.test(t));
        if (yearMatch) {
            yearFolder = yearMatch;
        }

        const safeName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
        const filename = `${yearFolder}/${Date.now()}-${safeName}`;

        // The watermark has already been applied in the browser prior to upload via HTML5 Canvas.
        // We just need to save the buffer directly to R2.

        // 1. Upload to R2 Bucket
        await env.MEDIA_BUCKET.put(filename, arrayBuffer, {
            httpMetadata: { contentType: file.type }
        });

        // 2. Insert into D1 Database
        const result = await env.DB.prepare(
            'INSERT INTO Artworks (filename, caption, display_caption, tags) VALUES (?, ?, ?, ?) RETURNING *'
        ).bind(filename, caption, display_caption, tags).first();

        return new Response(JSON.stringify(result), {
            headers: { 'Content-Type': 'application/json' },
            status: 201
        });

    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), { status: 500 });
    }
}
