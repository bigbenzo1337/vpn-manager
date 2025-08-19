#!/usr/bin/env node

require("dotenv").config();
const knex = require("knex");
const knexfile = require("../knexfile");

async function setupDatabase() {
  console.log("🔧 Setting up VPN Manager Service database...");

  const environment = process.env.NODE_ENV || "development";
  const config = knexfile[environment];
  const db = knex(config);

  try {
    // Test database connection
    await db.raw("SELECT 1");
    console.log("✅ Database connection successful");

    // Run migrations
    console.log("📦 Running migrations...");
    await db.migrate.latest();
    console.log("✅ Migrations completed");

    // Check if we have any servers
    const serverCount = await db("vpn_servers").count("* as count").first();

    if (parseInt(serverCount.count) === 0) {
      console.log("📝 No servers found. You can add servers using the API:");
      console.log("");
      console.log("curl -X POST http://localhost:3001/api/v1/servers \\");
      console.log('  -H "Content-Type: application/json" \\');
      console.log('  -H "x-api-key: YOUR_ADMIN_API_KEY" \\');
      console.log("  -d '{");
      console.log('    "name": "VPN Server 1",');
      console.log('    "ip_address": "192.168.1.100",');
      console.log('    "port": 3000,');
      console.log('    "api_key": "your-api-key-here",');
      console.log('    "max_clients": 250');
      console.log("  }'");
      console.log("");
    } else {
      console.log(`✅ Found ${serverCount.count} existing server(s)`);
    }

    console.log("");
    console.log("🎉 Database setup completed!");
    console.log("");
    console.log("Next steps:");
    console.log("1. Create admin API key: npm run create-admin");
    console.log("2. Start the service: npm start");
    console.log("3. Add VPN servers via API");
    console.log(
      "4. Test health checks: curl http://localhost:3001/api/v1/servers"
    );
    console.log("");
  } catch (error) {
    console.error("❌ Database setup failed:", error.message);

    // Provide helpful error messages
    if (error.code === "ECONNREFUSED") {
      console.error("");
      console.error("💡 Database connection failed. Please check:");
      console.error("   1. PostgreSQL is running");
      console.error("   2. Database credentials in .env file");
      console.error("   3. Database exists: createdb vpn_manager");
    } else if (
      error.message.includes("relation") &&
      error.message.includes("does not exist")
    ) {
      console.error("");
      console.error("💡 Migration issue. Please check:");
      console.error("   1. Database exists: createdb vpn_manager");
      console.error("   2. Run migrations manually: npm run migrate");
    }

    process.exit(1);
  } finally {
    await db.destroy();
  }
}

if (require.main === module) {
  setupDatabase();
}

module.exports = { setupDatabase };
