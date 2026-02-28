// This route handles image uploads from the Admin dashboard
// It uses WebAssembly for image processing (since Cloudflare Workers don't support Sharp)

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
        const tags = formData.get('tags') || '[]'; // JSON array string

        if (!file) {
            return new Response(JSON.stringify({ error: 'No image uploaded' }), { status: 400 });
        }

        const arrayBuffer = await file.arrayBuffer();
        const filename = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`;

        // Here we would normally apply the watermark using @jsquash or similar WASM libraries.
        // For simplicity in this immediate step (to ensure the R2/D1 connection works first before
        // adding heavy WASM processing), we will upload the raw image.
        // In a production environment with proper WASM bundling for Pages, we would process `arrayBuffer` here.

        // 1. Upload to R2 Bucket
        await env.MEDIA_BUCKET.put(filename, arrayBuffer, {
            httpMetadata: { contentType: file.type }
        });

        // 2. Insert into D1 Database
        const result = await env.DB.prepare(
            'INSERT INTO Artworks (filename, caption, tags) VALUES (?, ?, ?) RETURNING *'
        ).bind(filename, caption, tags).first();

        return new Response(JSON.stringify(result), {
            headers: { 'Content-Type': 'application/json' },
            status: 201
        });

    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), { status: 500 });
    }
}
