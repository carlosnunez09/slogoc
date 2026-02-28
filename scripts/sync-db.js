import { readFile, writeFile } from "fs/promises";
import { join } from "path";
import { execSync } from "child_process";
import { fileURLToPath } from "url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const ROOT = join(__dirname, "..");
const ART_FILE = join(ROOT, "src", "data", "art.js");

async function syncDb() {
    console.log("🔄 Syncing local art.js to Cloudflare D1...");

    // 1. Read art.js
    const content = await readFile(ART_FILE, "utf-8");

    // We basically need to extract the array of objects avoiding an actual import 
    // since the image URLs use import.meta.url which breaks in raw node.
    let jsonMatch = content.match(/export const recentArtData = (\[[\s\S]*?\]);/);
    if (!jsonMatch) {
        console.error("❌ Could not parse recentArtData array from art.js");
        process.exit(1);
    }

    // Strip out the new URL() stuff to make it parseable JSON
    let rawArrayString = jsonMatch[1]
        .replace(/new URL\([^,]+,\s*import\.meta\.url\)\.href/g, '""')
        .replace(/'/g, '"')
        .replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":'); // Quote keys

    // Quick and dirty manual url reconstruction from the original file 
    // since the regex above wiped them:
    const lines = jsonMatch[1].split('\n');
    const items = [];
    let currentItem = {};

    for (const line of lines) {
        if (line.includes("id:")) currentItem.id = parseInt(line.match(/id:\s*(\d+)/)[1]);
        if (line.includes("caption:")) currentItem.caption = line.match(/caption:\s*'([^']+)'/)[1];
        if (line.includes("assets/watermarked/")) {
            currentItem.filename = line.match(/watermarked\/([^']+)'/)[1];
        }
        if (line.includes("tags:")) {
            const tagsMatch = line.match(/tags:\s*(\[[^\]]+\])/);
            if (tagsMatch) {
                // safely parse the tags array single quotes to double
                currentItem.tags = JSON.parse(tagsMatch[1].replace(/'/g, '"'));
            }
        }
        if (line.includes("}")) {
            if (currentItem.filename) items.push({ ...currentItem });
            currentItem = {};
        }
    }

    console.log(`📦 Found ${items.length} artworks in art.js`);

    // 2. Generate SQL insert commands (using INSERT OR IGNORE to prevent duplicates)
    // Assuming filename is uniquely identifying the artwork
    console.log("📝 Generating SQL...");
    let sql = "CREATE TABLE IF NOT EXISTS Artworks (id INTEGER PRIMARY KEY AUTOINCREMENT, filename TEXT UNIQUE NOT NULL, caption TEXT, tags TEXT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);\n";

    for (const item of items) {
        const caption = item.caption.replace(/'/g, "''"); // Escape single quotes for SQL
        const tags = JSON.stringify(item.tags).replace(/'/g, "''");

        // We ensure filename is UNIQUE in db so we can safely run this multiple times
        sql += `INSERT OR IGNORE INTO Artworks (filename, caption, tags) VALUES ('/assets/watermarked/${item.filename}', '${caption}', '${tags}');\n`;
    }

    const sqlFile = join(ROOT, "sync.sql");
    await writeFile(sqlFile, sql);

    // 3. Execute against Remote D1
    console.log("☁️  Uploading to Cloudflare D1 Remote Database...");
    try {
        execSync(`npx wrangler d1 execute slogoc-db --remote --file=sync.sql`, { stdio: "inherit" });
        console.log("✅ D1 Metadata Sync complete!\n");
    } catch (err) {
        console.error("❌ Sync to D1 failed. Make sure you are logged in to wrangler.");
        return;
    }

    // 4. Upload images to R2
    console.log("☁️  Uploading Images to Cloudflare R2 Remote Bucket...");
    let successCount = 0;

    const BUCKET = "slogoc-media";

    // Upload sequentially to avoid overloading the local CLI
    for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const r2Path = `${item.filename}`; // e.g. 2024/DesBar.png
        // the local file is in src/assets/watermarked/2024/DesBar.png
        const localPath = join(ROOT, "src", "assets", "watermarked", item.filename);

        console.log(`   [${i + 1}/${items.length}] Uploading ${r2Path}...`);
        try {
            // Using execFileSync to avoid cmd.exe shell expansion breaking on '&'
            require('child_process').execFileSync(
                process.platform === 'win32' ? 'npx.cmd' : 'npx',
                ['wrangler', 'r2', 'object', 'put', `${BUCKET}/${r2Path}`, `--file=${localPath}`, '--remote'],
                { stdio: "pipe" }
            );
            successCount++;
        } catch (err) {
            console.log(`   ⚠️ Failed to upload ${r2Path}: ${err.message}`);
        }
    }

    console.log(`\n✅ R2 Sync complete! Uploaded ${successCount}/${items.length} images.`);
    console.log("🎉 All metadata and images securely synced to Cloudflare!");
}

syncDb();
