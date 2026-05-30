// ═══════════════════════════════════════════════════════════════════════════
// auth.js — admin passcode + rate-limit helpers shared by every protected route.
// ═══════════════════════════════════════════════════════════════════════════
//
// There's no user system on this site — just a single ADMIN_PASSCODE secret
// set in wrangler.toml. Routes check the `x-admin-passcode` header against
// that value. Failed attempts are tracked per-IP in KV with a 5-strikes /
// 15-minute lockout so a brute-force attacker gets stopped quickly.
//
// /// SUGGESTION: blog.js, art.js, upload.js (and others) still use the
// /// LOW-LEVEL primitives (checkRateLimit + recordFailedAttempt +
// /// clearFailedAttempts) inline — ~15 lines repeated per handler. This
// /// file already provides the higher-level `checkAdminPasscode` which
// /// commissions.js uses. Migrate the rest to it; each handler shrinks
// /// from 15 lines of boilerplate to 2.

/**
 * Rate limiting utility for Cloudflare Pages using KV
 * Blocks an IP after 5 failed passcode attempts for 15 minutes.
 *
 * Returns:
 *   { isBlocked: boolean, ip, kvKey, attempts }
 * - kvKey lets the caller record/clear failures on the same key without re-deriving it.
 * - attempts is the count BEFORE this request; recordFailedAttempt() increments.
 */
export async function checkRateLimit(request, env) {
    // cf-connecting-ip is set by Cloudflare's edge — same value as the real client IP.
    const ip = request.headers.get('cf-connecting-ip') || 'unknown-ip';
    const kvKey = `ratelimit:${ip}`;

    // Get current failed attempts
    let attempts = await env.RATE_LIMITS.get(kvKey);
    attempts = attempts ? parseInt(attempts, 10) : 0;

    // Threshold is 5 — adjust here if we want to relax/tighten the policy.
    if (attempts >= 5) {
        return { isBlocked: true, ip, kvKey, attempts };
    }

    return { isBlocked: false, ip, kvKey, attempts };
}

/**
 * Bump the failure counter for this IP. TTL is 15 minutes so the counter
 * naturally expires — successful auth simply doesn't reset it for that user,
 * but new wrong attempts re-extend the lockout.
 */
export async function recordFailedAttempt(env, kvKey, currentAttempts) {
    // Increment attempts and set expiration to 15 minutes (900 seconds)
    await env.RATE_LIMITS.put(kvKey, (currentAttempts + 1).toString(), { expirationTtl: 900 });
}

/**
 * Wipe the failure counter on successful auth. Without this, an artist
 * who fat-fingers their passcode 3 times in a row would still trip the
 * lockout on attempt 5 even though they're currently authed.
 */
export async function clearFailedAttempts(env, kvKey) {
    // Reset upon successful authorization
    await env.RATE_LIMITS.delete(kvKey);
}

/**
 * Combined admin passcode check: rate-limit → verify passcode → clear on success.
 * Returns { authorized: true } on success,
 * or { authorized: false, response: Response } with the error response to return.
 *
 * Usage pattern in a route handler:
 *   const auth = await checkAdminPasscode(request, env);
 *   if (!auth.authorized) return auth.response;
 *   // ...do admin work...
 */
export async function checkAdminPasscode(request, env) {
    const rateLimit = await checkRateLimit(request, env);
    if (rateLimit.isBlocked) {
        return {
            authorized: false,
            response: new Response(JSON.stringify({ error: 'Too many failed attempts. Try again in 15 minutes.' }), {
                status: 429,
                headers: { 'Content-Type': 'application/json' }
            })
        };
    }

    const passcode = request.headers.get('x-admin-passcode');
    if (!passcode || passcode !== env.ADMIN_PASSCODE) {
        await recordFailedAttempt(env, rateLimit.kvKey, rateLimit.attempts);
        return {
            authorized: false,
            response: new Response(JSON.stringify({ error: 'Unauthorized: Invalid Admin Passcode' }), {
                status: 401,
                headers: { 'Content-Type': 'application/json' }
            })
        };
    }

    await clearFailedAttempts(env, rateLimit.kvKey);
    return { authorized: true };
}

