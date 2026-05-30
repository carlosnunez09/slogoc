// ═══════════════════════════════════════════════════════════════════════════
// commission-id.js — gap-filling ID allocator.
// ═══════════════════════════════════════════════════════════════════════════
//
// Most apps just AUTO_INCREMENT a primary key. We want to reuse deleted IDs
// instead — if commissions 1, 2, 3, 5 exist, the next submission becomes 4,
// not 6. Why: keeps the visible ID numbers small for the artist managing the
// admin dashboard, and feels less "leaky" to clients seeing their ref number.
//
// The SQL trick: self-join the table to itself shifted by 1, then find the
// first row whose +1 doesn't exist. If no gaps, COALESCE falls back to 1
// (for the initial insert into an empty table).
//
// Two exports because tests use better-sqlite3 (sync .get()) while production
// uses D1 (async .first()) — same query, two adapters.

/**
 * Finds the lowest available commission ID by filling gaps in the sequence.
 * Works with both better-sqlite3 (sync) and Cloudflare D1 (async).
 *
 * @param {import('better-sqlite3').Database} db - better-sqlite3 instance (tests)
 * @returns {number} next available ID
 */
export function findNextCommissionId(db) {
    const row = db.prepare(`
        SELECT COALESCE(
          (SELECT t1.id + 1
           FROM Commissions t1
           LEFT JOIN Commissions t2 ON t2.id = t1.id + 1
           WHERE t2.id IS NULL
           ORDER BY t1.id ASC
           LIMIT 1),
          1
        ) AS next_id
    `).get();
    return row.next_id;
}

/**
 * D1-compatible version for use in Cloudflare Workers.
 * @param {import('@cloudflare/workers-types').D1Database} d1
 * @returns {Promise<number>}
 */
export async function findNextCommissionIdD1(d1) {
    const row = await d1.prepare(`
        SELECT COALESCE(
          (SELECT t1.id + 1
           FROM Commissions t1
           LEFT JOIN Commissions t2 ON t2.id = t1.id + 1
           WHERE t2.id IS NULL
           ORDER BY t1.id ASC
           LIMIT 1),
          1
        ) AS next_id
    `).first();
    return row.next_id;
}
