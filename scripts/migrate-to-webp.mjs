/**
 * migrate-to-webp.mjs
 *
 * Converts all non-WebP images in R2 to WebP and updates D1 references.
 * Originals are kept in R2 — delete them manually after verifying everything works.
 *
 * Usage:
 *   node scripts/migrate-to-webp.mjs           # real run
 *   node scripts/migrate-to-webp.mjs --dry-run # preview only, no changes
 */

import { execSync, spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { writeFileSync, unlinkSync, existsSync, mkdirSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import sharp from 'sharp';

const DRY_RUN = process.argv.includes('--dry-run');
const DB = 'slogoc-db';
const BUCKET = 'slogoc-media';
const TMP = join(tmpdir(), 'webp-migration');

if (!existsSync(TMP)) mkdirSync(TMP, { recursive: true });

if (DRY_RUN) console.log('🔍 DRY RUN — no changes will be made\n');

// ─── Helpers ────────────────────────────────────────────────────────────────

function toWebpKey(key) {
  return key.replace(/\.[^/.]+$/, '') + '.webp';
}

// Old DB records have /assets/watermarked/ prefix but R2 stores without it.
// art.js strips this prefix when building URLs, so the actual R2 key is the remainder.
function dbToR2Key(dbFilename) {
  return dbFilename.replace(/^\/assets\/watermarked\//, '');
}

const WRANGLER = fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url));

function wrangler(args) {
  const result = spawnSync(process.execPath, [WRANGLER, ...args], { encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error((result.stderr || result.stdout || 'unknown error').trim());
  }
  return (result.stdout || '') + (result.stderr || '');
}

function d1Query(sql) {
  const raw = wrangler(['d1', 'execute', DB, '--remote', '--command', sql, '--json']);
  const jsonStart = raw.indexOf('[');
  if (jsonStart === -1) throw new Error(`No JSON in wrangler output:\n${raw}`);
  return JSON.parse(raw.slice(jsonStart));
}

function r2Get(key, outFile) {
  wrangler(['r2', 'object', 'get', `${BUCKET}/${key}`, '--remote', '--file', outFile]);
}

function r2Put(key, inFile) {
  wrangler(['r2', 'object', 'put', `${BUCKET}/${key}`, '--remote', '--file', inFile, '--content-type', 'image/webp']);
}

async function convertToWebP(inFile, outFile) {
  await sharp(inFile).webp({ quality: 90 }).toFile(outFile);
}

function cleanup(...files) {
  for (const f of files) {
    try { if (existsSync(f)) unlinkSync(f); } catch {}
  }
}

// ─── Migrate Artworks ────────────────────────────────────────────────────────

async function migrateArtworks() {
  console.log('━━━ Artworks ━━━');

  const rows = d1Query("SELECT id, filename FROM Artworks WHERE filename NOT LIKE '%.webp'");
  const artworks = rows[0]?.results ?? [];

  if (artworks.length === 0) {
    console.log('  All artworks are already WebP.\n');
    return;
  }

  console.log(`  Found ${artworks.length} artwork(s) to convert.\n`);

  for (const { id, filename } of artworks) {
    const r2Key = dbToR2Key(filename);           // actual key in R2
    const newR2Key = toWebpKey(r2Key);           // new .webp key in R2
    const newDbFilename = toWebpKey(r2Key);      // what we store in DB (clean, no prefix)
    console.log(`  [${id}] ${filename}  →  ${newDbFilename}`);

    if (DRY_RUN) continue;

    const tmpIn = join(TMP, `art-${id}-in`);
    const tmpOut = join(TMP, `art-${id}.webp`);

    try {
      r2Get(r2Key, tmpIn);
      await convertToWebP(tmpIn, tmpOut);
      r2Put(newR2Key, tmpOut);
      d1Query(`UPDATE Artworks SET filename='${newDbFilename}' WHERE id=${id}`);
      console.log(`    ✓ done`);
    } catch (e) {
      console.error(`    ✗ failed: ${e.message}`);
    } finally {
      cleanup(tmpIn, tmpOut);
    }
  }

  console.log();
}

// ─── Migrate Commission Reference Images ────────────────────────────────────

async function migrateCommissions() {
  console.log('━━━ Commission reference images ━━━');

  const rows = d1Query(
    "SELECT id, reference_urls FROM Commissions WHERE reference_urls IS NOT NULL AND reference_urls != '[]'"
  );
  const commissions = rows[0]?.results ?? [];

  const toProcess = commissions.filter(c => {
    const keys = JSON.parse(c.reference_urls);
    return keys.some(k => !k.endsWith('.webp'));
  });

  if (toProcess.length === 0) {
    console.log('  All commission reference images are already WebP.\n');
    return;
  }

  console.log(`  Found ${toProcess.length} commission(s) with non-WebP references.\n`);

  for (const { id, reference_urls } of toProcess) {
    const keys = JSON.parse(reference_urls);
    const newKeys = [...keys];
    let changed = false;

    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      if (key.endsWith('.webp')) continue;

      const newKey = toWebpKey(key);
      console.log(`  Commission ${id}: ${key}  →  ${newKey}`);
      newKeys[i] = newKey;
      changed = true;

      if (DRY_RUN) continue;

      const tmpIn = join(TMP, `comm-${id}-${i}-in`);
      const tmpOut = join(TMP, `comm-${id}-${i}.webp`);

      try {
        r2Get(key, tmpIn);
        await convertToWebP(tmpIn, tmpOut);
        r2Put(newKey, tmpOut);
        console.log(`    ✓ uploaded ${newKey}`);
      } catch (e) {
        console.error(`    ✗ failed: ${e.message}`);
        newKeys[i] = key; // revert key on failure
        changed = newKeys.some((k, idx) => k !== keys[idx]);
      } finally {
        cleanup(tmpIn, tmpOut);
      }
    }

    if (!DRY_RUN && changed) {
      d1Query(
        `UPDATE Commissions SET reference_urls='${JSON.stringify(newKeys).replace(/'/g, "''")}' WHERE id=${id}`
      );
      console.log(`  Commission ${id}: DB updated.\n`);
    }
  }

  console.log();
}

// ─── Main ────────────────────────────────────────────────────────────────────

(async () => {
  try {
    await migrateArtworks();
    await migrateCommissions();
    console.log(DRY_RUN ? '🔍 Dry run complete.' : '✅ Migration complete.');
    console.log('   Original files remain in R2. Delete them manually once you\'re satisfied.');
  } catch (e) {
    console.error('Fatal error:', e.message);
    process.exit(1);
  }
})();
