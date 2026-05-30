// ═══════════════════════════════════════════════════════════════════════════
// /api/blog — public list (GET) + admin write operations.
// ═══════════════════════════════════════════════════════════════════════════
//
// Blog posts power the announcements feed in the home sidebar.
// Schema (D1):
//   id, title, content (markdown), pinned (0/1), created_at
//
// Pinned posts sort to the top; otherwise newest first.
//
// /// SUGGESTION: every admin handler in this file repeats the same ~12-line
// /// rate-limit + passcode block. Replace with `checkAdminPasscode` from
// /// ./auth.js — one function call. Same pattern applies in upload.js, art.js, etc.

import { checkRateLimit, recordFailedAttempt, clearFailedAttempts } from './auth';

// Public: list every blog post, pinned first then newest first.
export async function onRequestGet(context) {
    const { env } = context;

    try {
        const { results } = await env.DB.prepare('SELECT * FROM BlogPosts ORDER BY pinned DESC, created_at DESC').all();

        return new Response(JSON.stringify(results), {
            headers: { 'Content-Type': 'application/json' },
            status: 200
        });
    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), {
            headers: { 'Content-Type': 'application/json' },
            status: 500
        });
    }
}

// Admin: create a new blog post. Body is JSON: { title, content }.
// `created_at` is set by the DB default; `pinned` defaults to 0.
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

        const { title, content } = await request.json();

        if (!title || !content) {
            return new Response(JSON.stringify({ error: 'Title and content are required' }), { status: 400 });
        }

        const result = await env.DB.prepare(
            'INSERT INTO BlogPosts (title, content) VALUES (?, ?) RETURNING *'
        ).bind(title, content).first();

        return new Response(JSON.stringify(result), {
            headers: { 'Content-Type': 'application/json' },
            status: 201
        });
    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), { status: 500 });
    }
}

// Admin: delete a blog post by id. Hard delete — no recovery.
export async function onRequestDelete({ request, env }) {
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

        const url = new URL(request.url);
        const id = url.searchParams.get('id');

        if (!id) {
            return new Response(JSON.stringify({ error: 'ID is required' }), { status: 400 });
        }

        const result = await env.DB.prepare(
            'DELETE FROM BlogPosts WHERE id = ? RETURNING id'
        ).bind(id).first();

        if (!result) {
            return new Response(JSON.stringify({ error: 'Post not found' }), {
                headers: { 'Content-Type': 'application/json' },
                status: 404
            });
        }

        return new Response(JSON.stringify({ success: true }), {
            headers: { 'Content-Type': 'application/json' },
            status: 200
        });
    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), { status: 500 });
    }
}

// Admin: edit a blog post or toggle its pinned state.
//
// Two distinct shapes are supported in the JSON body:
//   { pinned: 0|1 }                     → pin toggle only
//   { title: '...', content: '...' }    → full edit
// The "pin only" form is detected by the absence of title/content so a
// quick admin pin click doesn't need to send the full body.
export async function onRequestPatch({ request, env }) {
    try {
        const rateLimit = await checkRateLimit(request, env);
        if (rateLimit.isBlocked) {
            return new Response(JSON.stringify({ error: 'Too many failed attempts. Try again in 15 minutes.' }), { status: 429 });
        }

        const passcode = request.headers.get('x-admin-passcode');
        if (!passcode || passcode !== env.ADMIN_PASSCODE) {
            await recordFailedAttempt(env, rateLimit.kvKey, rateLimit.attempts);
            return new Response(JSON.stringify({ error: 'Unauthorized: Invalid Admin Passcode' }), { status: 401 });
        }

        await clearFailedAttempts(env, rateLimit.kvKey);

        const url = new URL(request.url);
        const id = url.searchParams.get('id');
        if (!id) {
            return new Response(JSON.stringify({ error: 'ID is required' }), { status: 400 });
        }

        const body = await request.json();

        // Pin toggle — only field being changed
        if (typeof body.pinned === 'number' && !body.title && !body.content) {
            const result = await env.DB.prepare(
                'UPDATE BlogPosts SET pinned = ? WHERE id = ? RETURNING *'
            ).bind(body.pinned, id).first();
            if (!result) return new Response(JSON.stringify({ error: 'Post not found' }), { status: 404 });
            return new Response(JSON.stringify({ success: true, post: result }), {
                headers: { 'Content-Type': 'application/json' }, status: 200
            });
        }

        const { title, content } = body;
        if (!title || !content) {
            return new Response(JSON.stringify({ error: 'Title and content are required' }), { status: 400 });
        }

        const result = await env.DB.prepare(
            'UPDATE BlogPosts SET title = ?, content = ? WHERE id = ? RETURNING *'
        ).bind(title, content, id).first();

        if (!result) {
            return new Response(JSON.stringify({ error: 'Post not found' }), { status: 404 });
        }

        return new Response(JSON.stringify({ success: true, post: result }), {
            headers: { 'Content-Type': 'application/json' },
            status: 200
        });
    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), { status: 500 });
    }
}
