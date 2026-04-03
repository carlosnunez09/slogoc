#!/usr/bin/env node
// Converts watermark.svg → src/assets/watermark-wm.png at A3 resolution (4961×3508)
// with a transparent background. Run once (or whenever the SVG changes):
//   node scripts/generate-watermark-png.js

import sharp from 'sharp';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const svgPath   = resolve(__dirname, '../src/assets/watermark.svg');
const outPath   = resolve(__dirname, '../src/assets/watermark-wm.png');

const WIDTH  = 4961;
const HEIGHT = 3508;

const svgText = readFileSync(svgPath, 'utf8');

// Inject explicit pixel dimensions so sharp renders at the right size
const sized = svgText
  .replace(/(<svg[^>]*)\bwidth="[^"]*"/, `$1width="${WIDTH}"`)
  .replace(/(<svg[^>]*)\bheight="[^"]*"/, `$1height="${HEIGHT}"`);

console.log(`Rendering SVG at ${WIDTH}×${HEIGHT}…`);

await sharp(Buffer.from(sized))
  .resize(WIDTH, HEIGHT)
  .png({ compressionLevel: 9 })
  .toFile(outPath);

console.log(`✓ Written to ${outPath}`);
