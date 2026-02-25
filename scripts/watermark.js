/**
 * Watermark Script
 * ----------------
 * Overlays watermark_done.png on every image in rawartworks/{year}/
 * and outputs to src/assets/watermarked/{year}/
 *
 * Runs automatically before `npm run build` via the "prebuild" hook.
 * Can also be run standalone: `node scripts/watermark.js`
 */

import sharp from "sharp";
import { readdir, mkdir, stat, readFile } from "fs/promises";
import { join, extname, relative } from "path";
import { fileURLToPath } from "url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const ROOT = join(__dirname, "..");

const RAW_DIR = join(ROOT, "src", "assets", "rawartworks");
const OUT_DIR = join(ROOT, "src", "assets", "watermarked");
// Changed to the new SVG format name
const WATERMARK_PATH = join(RAW_DIR, "watermark", "slogoc.svg");

const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".tiff"]);

/**
 * Recursively collect all image files from a directory,
 * skipping the watermark/ subfolder itself.
 */
async function collectImages(dir) {
    const entries = await readdir(dir, { withFileTypes: true });
    const files = [];

    for (const entry of entries) {
        const fullPath = join(dir, entry.name);

        if (entry.isDirectory()) {
            // Skip the watermark source folder
            if (entry.name.toLowerCase() === "watermark") continue;
            files.push(...(await collectImages(fullPath)));
        } else if (IMAGE_EXTS.has(extname(entry.name).toLowerCase())) {
            files.push(fullPath);
        }
    }
    return files;
}

/**
 * Check if the watermarked version is already up-to-date
 */
async function isUpToDate(srcPath, destPath) {
    try {
        const [srcStat, destStat] = await Promise.all([
            stat(srcPath),
            stat(destPath),
        ]);
        return destStat.mtimeMs >= srcStat.mtimeMs;
    } catch {
        return false;
    }
}

const CONF_PATH = join(RAW_DIR, "watermark", "watermark.conf");

async function main() {
    console.log("🎨 Watermark pipeline (Sharp SVG) starting...");

    // Default configuration settings
    const config = {
        size: 95,
        opacity: 1.0,
        gravity: "center",
        blend: "over"
    };

    // Load custom settings from watermark.conf if it exists
    try {
        const confText = await readFile(CONF_PATH, "utf8");
        for (let line of confText.split("\n")) {
            line = line.split("#")[0].trim(); // Ignore comments
            if (!line) continue;
            const [k, v] = line.split("=");
            if (k && v) {
                const key = k.trim().toLowerCase();
                const val = v.trim();
                // Parse numbers for size and opacity
                if (key === "size" || key === "opacity") config[key] = parseFloat(val);
                else config[key] = val; // strings for blend/gravity
            }
        }
        console.log("   ⚙️ Loaded custom config:", config);
    } catch {
        console.log("   ⚙️ Using default config:", config);
    }

    // Read the raw SVG file bytes
    let watermarkSvgBytes;
    try {
        watermarkSvgBytes = await readFile(WATERMARK_PATH);
    } catch (err) {
        if (err.code === "ENOENT") {
            console.log("   ⚠️ Watermark SVG not found! Skipping watermark generation.\n   (This is normal in Cloudflare/CI if the raw artworks folder is gitignored)");
            return;
        }
        throw err;
    }

    // Convert buffer to string to inject dynamic opacity into the SVG directly
    let svgText = watermarkSvgBytes.toString("utf8");
    if (config.opacity !== 1.0) {
        // Insert opacity attribute into the opening <svg> tag natively
        svgText = svgText.replace("<svg", `<svg opacity="${config.opacity}"`);
    }
    const finalSvgBuffer = Buffer.from(svgText, "utf8");

    const images = await collectImages(RAW_DIR);
    console.log(`   Found ${images.length} source images`);

    let processed = 0;
    let skipped = 0;

    for (const imgPath of images) {
        // Output as PNG always
        const relPath = relative(RAW_DIR, imgPath);
        const destPathPng = join(OUT_DIR, relPath).replace(/\.[^/.]+$/, ".png");

        if (await isUpToDate(imgPath, destPathPng)) {
            skipped++;
            continue;
        }

        const destDir = join(destPathPng, "..");
        await mkdir(destDir, { recursive: true });

        // Get dimensions of the target artwork
        const source = sharp(imgPath);
        const { width, height } = await source.metadata();

        // 1) Render the SVG dynamically based on the configured size percentage
        const sizeMultiplier = config.size / 100;
        const renderedWatermark = await sharp(finalSvgBuffer)
            .resize({
                width: Math.floor(width * sizeMultiplier),
                height: Math.floor(height * sizeMultiplier),
                fit: "inside"
            })
            .png()
            .toBuffer();

        // 2) Composite the rendered vector onto the image with configured blend and gravity
        await source
            .composite([
                {
                    input: renderedWatermark,
                    blend: config.blend,
                    gravity: config.gravity,
                },
            ])
            .toFile(destPathPng);

        processed++;
        const finalStat = await stat(destPathPng);
        const kb = (finalStat.size / 1024).toFixed(1);
        console.log(`   ✅ ${relPath} [${kb} kB]`);
    }

    console.log(
        `\n🎨 Watermark pipeline complete: ${processed} processed, ${skipped} skipped (up-to-date)`
    );
}

main().catch((err) => {
    console.error("❌ Watermark pipeline failed:", err);
    process.exit(1);
});
