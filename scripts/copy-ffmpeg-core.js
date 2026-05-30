#!/usr/bin/env node
// Copies @ffmpeg/core single-threaded build artifacts into public/ffmpeg/ so
// they're served same-origin and pass the strict CSP. Runs automatically as a
// `prebuild` step and is safe to re-run.

import { copyFileSync, existsSync, mkdirSync, statSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root      = resolve(__dirname, '..');
// Use the ESM build — @ffmpeg/ffmpeg in 0.12.x creates a module-type Worker,
// so it loads the core via `await import(coreURL)` and needs a real ES module
// with a default export, not the UMD bundle.
const srcDir    = resolve(root, 'node_modules/@ffmpeg/core/dist/esm');
const dstDir    = resolve(root, 'public/ffmpeg');

// Only the small JS file is shipped via Pages. The 31 MB ffmpeg-core.wasm
// is too big for the 25 MiB Pages per-file limit, so it lives in R2 and is
// served via /api/image/static/... (upload with the r2:upload-ffmpeg scripts).
const files = ['ffmpeg-core.js'];

if (!existsSync(srcDir)) {
  // Not installed (e.g. CI before install). Silently skip — npm i will pick it up next.
  console.warn('[copy-ffmpeg-core] @ffmpeg/core not installed yet, skipping.');
  process.exit(0);
}

mkdirSync(dstDir, { recursive: true });

for (const f of files) {
  const src = resolve(srcDir, f);
  const dst = resolve(dstDir, f);
  if (!existsSync(src)) {
    console.error(`[copy-ffmpeg-core] missing source: ${src}`);
    process.exit(1);
  }
  copyFileSync(src, dst);
  const kb = Math.round(statSync(dst).size / 1024);
  console.log(`[copy-ffmpeg-core] ${f} (${kb} KB) → public/ffmpeg/`);
}
