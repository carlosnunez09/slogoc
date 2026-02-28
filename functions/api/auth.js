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
