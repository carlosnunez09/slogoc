/**
 * Rate limiting utility for Cloudflare Pages using KV
 * Blocks an IP after 5 failed passcode attempts for 15 minutes.
 */
export async function checkRateLimit(request, env) {
    const ip = request.headers.get('cf-connecting-ip') || 'unknown-ip';
    const kvKey = `ratelimit:${ip}`;

    // Get current failed attempts
    let attempts = await env.RATE_LIMITS.get(kvKey);
    attempts = attempts ? parseInt(attempts, 10) : 0;

    if (attempts >= 5) {
        return { isBlocked: true, ip, kvKey, attempts };
    }

    return { isBlocked: false, ip, kvKey, attempts };
}

export async function recordFailedAttempt(env, kvKey, currentAttempts) {
    // Increment attempts and set expiration to 15 minutes (900 seconds)
    await env.RATE_LIMITS.put(kvKey, (currentAttempts + 1).toString(), { expirationTtl: 900 });
}

export async function clearFailedAttempts(env, kvKey) {
    // Reset upon successful authorization
    await env.RATE_LIMITS.delete(kvKey);
}

/**
 * Combined admin passcode check: rate-limit → verify passcode → clear on success.
 * Returns { authorized: true } on success,
 * or { authorized: false, response: Response } with the error response to return.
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

