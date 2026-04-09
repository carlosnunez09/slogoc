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
