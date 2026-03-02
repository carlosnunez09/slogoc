import { execSync } from 'child_process';

console.log("🧪 Testing Local D1 Database Connection...");

// Test Artworks table
try {
    const output = execSync('npx wrangler d1 execute slogoc-db --local --command="SELECT count(*) as count FROM Artworks" --json');
    const result = JSON.parse(output.toString());
    console.log(`✅ Artworks table OK. Found ${result[0].results[0].count} artworks in local DB emulator.`);
} catch (e) {
    console.error("❌ Failed to query Artworks table. Did you run the schema migration?");
    process.exit(1);
}

// Test Commissions table
try {
    const output = execSync('npx wrangler d1 execute slogoc-db --local --command="SELECT count(*) as count FROM Commissions" --json');
    const result = JSON.parse(output.toString());
    console.log(`✅ Commissions table OK. Found ${result[0].results[0].count} commissions in local DB emulator.`);
} catch (e) {
    console.error("❌ Failed to query Commissions table. Run: npx wrangler d1 execute slogoc-db --local --file=commissions_schema.sql");
    process.exit(1);
}

console.log("🎉 All database tests passed!");
