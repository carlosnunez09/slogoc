import { execSync } from 'child_process';

console.log("🧪 Testing Local D1 Database Connection...");
try {
    const output = execSync('npx wrangler d1 execute slogoc-db --local --command="SELECT count(*) as count FROM Artworks" --json');
    const result = JSON.parse(output.toString());
    console.log(`✅ Success! Database is connected. Found ${result[0].results[0].count} artworks in local DB emulator.`);
} catch (e) {
    console.error("❌ Failed to connect to local D1 Database. Did you run the schema migration?");
    process.exit(1);
}
