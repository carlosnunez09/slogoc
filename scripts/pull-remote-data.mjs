/**
 * pull-remote-data.mjs
 *
 * Clones remote Cloudflare D1 and R2 data into local wrangler dev storage.
 *
 *   D1  → wrangler d1 export --remote, then applied locally
 *   R2  → listed via S3-compatible API, downloaded via wrangler r2 object get --remote,
 *          then stored locally via wrangler r2 object put --local
 *
 * Usage:
 *   node scripts/pull-remote-data.mjs
 *   node scripts/pull-remote-data.mjs --dry-run
 *
 * Required in .dev.vars:
 *   CLOUDFLARE_API_TOKEN=<Cloudflare API token>        ← Account → API Tokens → Create Token
 *     (needs D1 Read + R2 Read; wrangler login alone is not enough — this script runs non-interactively)
 *   CLOUDFLARE_ACCOUNT_ID=<your 32-char account ID>   ← Cloudflare Dashboard sidebar
 *   R2_ACCESS_KEY_ID=<your R2 Access Key ID>           ┐ R2 → Manage R2 API Tokens
 *   R2_SECRET_ACCESS_KEY=<your R2 Secret Access Key>   ┘   → Create API Token
 */

import { createHmac, createHash } from 'crypto';
import { spawnSync } from 'child_process';
import { readFileSync, existsSync, mkdirSync, unlinkSync, writeFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

// ── Config ────────────────────────────────────────────────────────────────────

const DRY_RUN      = process.argv.includes('--dry-run');
const FORCE        = process.argv.includes('--force');
const DB_NAME      = 'slogoc-db';
const R2_BUCKET    = 'slogoc-media';
const MANIFEST     = '.wrangler/r2-sync-manifest.json';

loadDevVars();

const CLOUDFLARE_API_TOKEN = process.env.CLOUDFLARE_API_TOKEN;
const ACCOUNT_ID           = process.env.CLOUDFLARE_ACCOUNT_ID;
const R2_ACCESS_KEY_ID     = process.env.R2_ACCESS_KEY_ID;
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY;

// ── Helpers ───────────────────────────────────────────────────────────────────

function loadDevVars() {
    if (!existsSync('.dev.vars')) return;
    for (const line of readFileSync('.dev.vars', 'utf8').split('\n')) {
        const eq = line.indexOf('=');
        if (eq === -1) continue;
        const key = line.slice(0, eq).trim();
        const val = line.slice(eq + 1).trim();
        if (key && !process.env[key]) process.env[key] = val;
    }
}

function isWranglerAuthenticated() {
    const r = spawnSync('npx wrangler whoami', { shell: true, encoding: 'utf8', env: process.env, stdio: 'pipe' });
    const out = `${r.stdout || ''}${r.stderr || ''}`;
    return r.status === 0 && !/not authenticated/i.test(out);
}

function run(cmd) {
    console.log(`  $ ${cmd}`);
    if (DRY_RUN) return { stdout: '', stderr: '', status: 0 };
    const r = spawnSync(cmd, { shell: true, encoding: 'utf8', env: process.env, stdio: 'inherit' });
    if (r.status !== 0) {
        console.error(r.stderr || r.stdout);
        throw new Error(`Command failed (exit ${r.status}): ${cmd}`);
    }
    return r;
}

function extractCreatedTables(sql) {
    const names = [];
    const seen = new Set();
    const re = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:"([^"]+)"|`([^`]+)`|\[([^\]]+)\]|([A-Za-z_][\w$]*))/gi;

    let match;
    while ((match = re.exec(sql)) !== null) {
        const name = match[1] || match[2] || match[3] || match[4];
        if (!name || name.startsWith('sqlite_') || seen.has(name)) continue;
        seen.add(name);
        names.push(name);
    }

    return names;
}

// ── S3 SigV4 helpers ──────────────────────────────────────────────────────────

function hmac(key, data) {
    return createHmac('sha256', key).update(data).digest();
}

function sha256hex(data) {
    return createHash('sha256').update(data).digest('hex');
}

function sigV4Headers(method, path, query, accessKey, secretKey, region, service, payload = '') {
    const host   = `${ACCOUNT_ID}.r2.cloudflarestorage.com`;
    const now    = new Date();
    const date   = now.toISOString().replace(/[:\-]|\.\d{3}/g, '').slice(0, 15) + 'Z';
    const ymd    = date.slice(0, 8);

    const payloadHash = sha256hex(payload);

    const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${date}\n`;
    const signedHeaders    = 'host;x-amz-content-sha256;x-amz-date';

    const sortedQuery = query
        ? query.split('&').sort().join('&')
        : '';

    const canonicalRequest = [
        method,
        path,
        sortedQuery,
        canonicalHeaders,
        signedHeaders,
        payloadHash,
    ].join('\n');

    const credScope  = `${ymd}/${region}/${service}/aws4_request`;
    const stringToSign = `AWS4-HMAC-SHA256\n${date}\n${credScope}\n${sha256hex(canonicalRequest)}`;

    const signingKey  = hmac(hmac(hmac(hmac(`AWS4${secretKey}`, ymd), region), service), 'aws4_request');
    const signature   = createHmac('sha256', signingKey).update(stringToSign).digest('hex');

    const authorization = `AWS4-HMAC-SHA256 Credential=${accessKey}/${credScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

    return {
        host,
        'x-amz-date': date,
        'x-amz-content-sha256': payloadHash,
        authorization,
    };
}

async function r2ListObjects() {
    const host    = `${ACCOUNT_ID}.r2.cloudflarestorage.com`;
    const allKeys = [];
    let token     = '';

    while (true) {
        const query = 'list-type=2' + (token ? `&continuation-token=${encodeURIComponent(token)}` : '');
        const path  = `/${R2_BUCKET}`;
        const url   = `https://${host}${path}?${query}`;

        const headers = sigV4Headers('GET', path, query, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, 'auto', 's3');

        const res  = await fetch(url, { headers });
        const text = await res.text();

        if (!res.ok) throw new Error(`R2 list failed (${res.status}): ${text}`);

        // Parse keys from XML and decode HTML entities (e.g. &amp; → &)
        const decodeXml = s => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
        const keys = [...text.matchAll(/<Key>([^<]+)<\/Key>/g)].map(m => decodeXml(m[1]));
        allKeys.push(...keys);

        const nextToken = text.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/)?.[1];
        if (!nextToken) break;
        token = nextToken;
    }

    return allKeys;
}

// ── D1 SQL reorderer ──────────────────────────────────────────────────────────
// The remote export may place tables that reference Commissions (Reviews,
// CouponRedemptions) *before* the Commissions table.  Wrangler D1 local runs
// each statement independently and validates FK constraints immediately, so
// we must ensure Commissions is created + populated first.
function reorderExportSql(sql) {
    // Split into logical blocks: each block starts at a CREATE TABLE line.
    // Lines before the first CREATE TABLE (e.g. PRAGMA) and lines after the
    // last INSERT (triggers, indexes, sqlite_sequence) are kept as-is.
    const createRe = /^CREATE TABLE/im;
    const trailingRe = /^(DELETE FROM sqlite_sequence|CREATE (?:UNIQUE )?INDEX|CREATE TRIGGER)/im;

    // Find where the trailing section begins
    const trailingMatch = trailingRe.exec(sql);
    const trailStart    = trailingMatch ? trailingMatch.index : sql.length;
    const trailSection  = sql.slice(trailStart);
    const bodySection   = sql.slice(0, trailStart);

    // Find where the first CREATE TABLE begins
    const firstCreate = createRe.exec(bodySection);
    if (!firstCreate) return sql; // nothing to reorder

    const preamble = bodySection.slice(0, firstCreate.index);
    const tablesPart = bodySection.slice(firstCreate.index);

    // Split into per-table blocks using CREATE TABLE as the delimiter.
    // Each element: { name, sql }
    const blockRe = /(?=^CREATE TABLE)/gim;
    const rawBlocks = tablesPart.split(blockRe).filter(Boolean);

    const blocks = rawBlocks.map(block => {
        const nameMatch = block.match(/^CREATE TABLE\s+(?:IF NOT EXISTS\s+)?["']?(\w+)["']?/i);
        return { name: nameMatch ? nameMatch[1] : '', sql: block };
    });

    // Move Commissions to the front so FK-referencing tables always find it.
    const commissionsIdx = blocks.findIndex(b => b.name === 'Commissions');
    if (commissionsIdx > 0) {
        const [commissionsBlock] = blocks.splice(commissionsIdx, 1);
        blocks.unshift(commissionsBlock);
    }

    return preamble + blocks.map(b => b.sql).join('') + trailSection;
}

// ── D1 Pull ───────────────────────────────────────────────────────────────────

async function pullD1() {
    console.log('\n── D1 ───────────────────────────────────────────────────────');

    const exportFile = join(tmpdir(), 'slogoc-remote-export.sql');

    console.log('  Exporting remote D1 (schema + data)...');
    run(`npx wrangler d1 export ${DB_NAME} --remote --output="${exportFile}"`);

    if (DRY_RUN) {
        console.log(`  [dry-run] would drop all local tables and apply ${exportFile}`);
        return;
    }

    // Drop all tables defined in the export so local schema drift does not break import.
    const exportSql = readFileSync(exportFile, 'utf8');
    const drops = extractCreatedTables(exportSql).reverse();

    if (drops.length === 0) {
        throw new Error(`No CREATE TABLE statements found in export: ${exportFile}`);
    }

    run(`npx wrangler d1 execute ${DB_NAME} --local --command "PRAGMA foreign_keys = OFF"`);
    for (const t of drops) {
        run(`npx wrangler d1 execute ${DB_NAME} --local --command "DROP TABLE IF EXISTS ${t}"`);
    }
    run(`npx wrangler d1 execute ${DB_NAME} --local --command "PRAGMA foreign_keys = ON"`);

    // Wrangler D1 local runs each statement independently and does not honour
    // PRAGMA foreign_keys = OFF written inside the file.  The remote export
    // emits Reviews + CouponRedemptions (both with FK refs to Commissions)
    // *before* the Commissions table itself, which causes FK validation to
    // fail at INSERT time.  Fix: reorder the SQL blocks so Commissions comes
    // first, then all other tables, leaving trailing statements (triggers,
    // indexes, sqlite_sequence) in place.
    const patched = reorderExportSql(exportSql);
    writeFileSync(exportFile, patched);

    console.log('  Applying remote schema + data to local D1...');
    run(`npx wrangler d1 execute ${DB_NAME} --local --file="${exportFile}"`);

    unlinkSync(exportFile);
    console.log('  ✓ D1 cloned.');
}

// ── R2 Pull ───────────────────────────────────────────────────────────────────

async function pullR2() {
    console.log('\n── R2 ───────────────────────────────────────────────────────');

    if (!R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) {
        console.error('  ERROR: R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY are required in .dev.vars');
        console.error('  Get them from: Cloudflare Dashboard → R2 → Manage R2 API Tokens\n');
        process.exit(1);
    }

    console.log('  Listing remote R2 objects...');
    const keys = await r2ListObjects();
    console.log(`  ${keys.length} objects found.`);

    // Load manifest of already-synced keys
    const synced = (!FORCE && existsSync(MANIFEST))
        ? new Set(JSON.parse(readFileSync(MANIFEST, 'utf8')))
        : new Set();

    const toSync = keys.filter(k => !synced.has(k));
    console.log(`  ${toSync.length} new, ${keys.length - toSync.length} already local.`);

    if (DRY_RUN) {
        toSync.slice(0, 10).forEach(k => console.log(`    + ${k}`));
        if (toSync.length > 10) console.log(`    ... and ${toSync.length - 10} more`);
        return;
    }

    if (toSync.length === 0) {
        console.log('  ✓ R2 already up to date.');
        return;
    }

    const tmpDir = join(tmpdir(), 'slogoc-r2-pull');
    mkdirSync(tmpDir, { recursive: true });

    let done = 0;
    let skipped = 0;
    const MAX_RETRIES = 3;
    const RETRY_DELAY_MS = 1500;

    for (const key of toSync) {
        const tmpFile = join(tmpDir, key.replace(/\//g, '__'));

        // Download from remote with retries for transient failures (e.g. terminated, timeout)
        let dl;
        let attempt = 0;
        while (true) {
            dl = spawnSync(`npx wrangler r2 object get "${R2_BUCKET}/${key}" --remote --file="${tmpFile}"`, { shell: true, encoding: 'utf8', env: process.env });
            if (dl.status === 0) break;

            const output = dl.stderr + dl.stdout;

            // Permanently missing — skip without retry
            if (output.includes('key does not exist') || output.includes('The specified key')) {
                dl = null; // signal "skip"
                break;
            }

            attempt++;
            if (attempt >= MAX_RETRIES) break;

            // Transient error — wait and retry
            process.stdout.write(`\r  [retry ${attempt}/${MAX_RETRIES - 1}] transient error on ${key}, waiting ${RETRY_DELAY_MS}ms...`);
            await new Promise(r => setTimeout(r, RETRY_DELAY_MS));
        }

        if (dl === null) {
            // Key doesn't exist remotely
            skipped++;
            synced.add(key);
            process.stdout.write(`\r  ${done}/${toSync.length} synced, ${skipped} skipped...`);
            continue;
        }

        if (dl.status !== 0) {
            // Still failing after retries — save progress and abort
            writeFileSync(MANIFEST, JSON.stringify([...synced], null, 2));
            console.error('\n' + (dl.stderr || dl.stdout));
            throw new Error(`r2 get failed for ${key} after ${MAX_RETRIES} attempts (progress saved — re-run to resume)`);
        }

        // Detect MIME type from extension
        const ext = key.split('.').pop().toLowerCase();
        const mime = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif' }[ext] ?? 'application/octet-stream';

        // Upload to local
        run(`npx wrangler r2 object put "${R2_BUCKET}/${key}" --local --file="${tmpFile}" --content-type="${mime}"`);

        unlinkSync(tmpFile);
        synced.add(key);
        done++;
        process.stdout.write(`\r  ${done}/${toSync.length} new objects synced...`);
    }

    // Save updated manifest
    writeFileSync(MANIFEST, JSON.stringify([...synced], null, 2));
    console.log(`\n  ✓ R2 synced (${done} new, ${skipped} missing, ${keys.length - toSync.length} already local).`);
}

// ── Main ──────────────────────────────────────────────────────────────────────

(async () => {
    const missing = [];
    if (!CLOUDFLARE_API_TOKEN && !isWranglerAuthenticated()) {
        missing.push(
            'CLOUDFLARE_API_TOKEN — not the same as R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY; ' +
            'create at dash.cloudflare.com/profile/api-tokens (D1 Read + R2 Read), ' +
            'or run `npx wrangler login` once in this terminal'
        );
    }
    if (!ACCOUNT_ID || ACCOUNT_ID.length !== 32) missing.push(`CLOUDFLARE_ACCOUNT_ID (must be 32 chars, got ${ACCOUNT_ID?.length ?? 0} — check for quotes or spaces in .dev.vars)`);
    if (!R2_ACCESS_KEY_ID)     missing.push('R2_ACCESS_KEY_ID');
    if (!R2_SECRET_ACCESS_KEY) missing.push('R2_SECRET_ACCESS_KEY');
    if (missing.length) {
        console.error('\n  Missing or invalid .dev.vars entries:');
        missing.forEach(m => console.error(`    ${m}`));
        process.exit(1);
    }

    console.log(DRY_RUN ? '\n[DRY RUN] No changes will be made.\n' : '\nCloning remote data to local...\n');

    await pullD1();
    await pullR2();

    console.log('\n✓ Done. Restart npm run dev:local.\n');
})();
