// This route handles image uploads from the Admin dashboard
// It uses @jsquash WebAssembly libraries to apply a watermark before uploading to R2.

import decodeJpeg from '@jsquash/jpeg/decode.js';
import decodePng from '@jsquash/png/decode.js';
import decodeWebp from '@jsquash/webp/decode.js';
import encodePng from '@jsquash/png/encode.js';
import resize from '@jsquash/resize';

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
        const tagsArray = JSON.parse(tags);

        // Find a year tag (e.g. "2024", "2025") to use as the folder path
        let yearFolder = new Date().getFullYear().toString(); // Default to current year
        const yearMatch = tagsArray.find(t => /^\d{4}$/.test(t));
        if (yearMatch) {
            yearFolder = yearMatch;
        }

        const safeName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
        const filename = `${yearFolder}/${Date.now()}-${safeName}`;

        // 1. Decode the uploaded image
        let imageData;
        const mimeType = file.type.toLowerCase();
        try {
            if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
                imageData = await decodeJpeg(arrayBuffer);
            } else if (mimeType === 'image/png') {
                imageData = await decodePng(arrayBuffer);
            } else if (mimeType === 'image/webp') {
                imageData = await decodeWebp(arrayBuffer);
            } else {
                throw new Error("Unsupported image format. Must be JPEG, PNG, or WebP.");
            }
        } catch (err) {
            console.error("Decoding error:", err);
            throw new Error(`Failed to decode image: ${err.message}`);
        }

        // 2. Generate Watermark (Simple Text Overlay equivalent using ImageData blending)
        // Since we don't have node-canvas, we'll draw a basic translucent box in the center 
        // with manual pixel manipulation as a simple, foolproof watermark.
        const width = imageData.width;
        const height = imageData.height;
        const boxWidth = Math.floor(width * 0.4);
        const boxHeight = Math.floor(height * 0.1);
        const startX = Math.floor((width - boxWidth) / 2);
        const startY = Math.floor((height - boxHeight) / 2);

        // Apply a gray, translucent box across the center (like a watermark bar)
        // Format of imageData.data is Uint8Array (R, G, B, A)
        for (let y = startY; y < startY + boxHeight; y++) {
            for (let x = startX; x < startX + boxWidth; x++) {
                const idx = (y * width + x) * 4;

                // For a checkered/stripe effect on the watermark bar
                if ((x + y) % 10 < 5) {
                    imageData.data[idx] = Math.max(0, imageData.data[idx] - 60);     // R
                    imageData.data[idx + 1] = Math.max(0, imageData.data[idx + 1] - 60); // G
                    imageData.data[idx + 2] = Math.max(0, imageData.data[idx + 2] - 60); // B
                    // Leave alpha alone
                }
            }
        }

        // 3. Encode back to PNG
        const watermarkedBuffer = await encodePng(imageData);

        // 4. Upload to R2 Bucket
        await env.MEDIA_BUCKET.put(filename, watermarkedBuffer, {
            httpMetadata: { contentType: 'image/png' }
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
