#!/usr/bin/env node

require("dotenv").config();
const db = require("../src/database/connection");
const ApiKey = require("../src/models/ApiKey");

async function createAdminKey() {
  console.log("🔑 Creating admin API key for VPN Manager Service...");

  try {
    // Test database connection first
    console.log("🔍 Testing database connection...");
    await db.raw("SELECT 1");
    console.log("✅ Database connection successful");

    // Check if admin key already exists
    console.log("🔍 Checking for existing admin key...");
    const existingKeys = await ApiKey.findAll();
    const adminKey = existingKeys.find((key) => key.name === "admin");

    if (adminKey) {
      console.log("⚠️  Admin API key already exists!");
      console.log(`   ID: ${adminKey.id}`);
      console.log(`   Name: ${adminKey.name}`);
      console.log(`   Active: ${adminKey.is_active}`);
      console.log(`   Created: ${adminKey.created_at}`);
      console.log("");
      console.log("To create a new admin key, first delete the existing one.");
      return;
    }

    console.log("📝 Creating new admin API key...");

    // Create admin API key
    const adminKeyData = {
      name: "admin",
      permissions: [
        "configs:read",
        "configs:write",
        "configs:delete",
        "servers:read",
        "servers:write",
        "servers:delete",
        "stats:read",
        "admin:keys",
      ],
      description:
        "Administrator API key with full access to VPN Manager Service",
      expires_in_days: 365, // Expires in 1 year
    };

    const result = await ApiKey.create(adminKeyData);

    console.log("✅ Admin API key created successfully!");
    console.log("");
    console.log(
      "🔐 IMPORTANT: Store this API key securely - it won't be shown again!"
    );
    console.log("");
    console.log("API Key Details:");
    console.log(`   ID: ${result.id}`);
    console.log(`   Name: ${result.name}`);
    console.log(`   Key: ${result.key}`);
    console.log(`   Permissions: ${result.permissions.join(", ")}`);
    console.log(`   Expires: ${result.expires_at}`);
    console.log("");
    console.log("📋 Usage Examples:");
    console.log("");
    console.log("1. Add a VPN server:");
    console.log(`curl -X POST http://localhost:3001/api/v1/servers \\`);
    console.log(`  -H "Content-Type: application/json" \\`);
    console.log(`  -H "x-api-key: ${result.key}" \\`);
    console.log(`  -d '{`);
    console.log(`    "name": "VPN Server 1",`);
    console.log(`    "ip_address": "192.168.1.100",`);
    console.log(`    "port": 3000,`);
    console.log(`    "api_key": "your-vpn-server-api-key",`);
    console.log(`    "max_clients": 250`);
    console.log(`  }'`);
    console.log("");
    console.log("2. Create a new API key for b4w-backend:");
    console.log(`curl -X POST http://localhost:3001/api/v1/api-keys \\`);
    console.log(`  -H "Content-Type: application/json" \\`);
    console.log(`  -H "x-api-key: ${result.key}" \\`);
    console.log(`  -d '{`);
    console.log(`    "name": "b4w-backend",`);
    console.log(
      `    "permissions": ["configs:read", "configs:write", "configs:delete", "servers:read", "stats:read"],`
    );
    console.log(`    "description": "API key for b4w-backend application"`);
    console.log(`  }'`);
    console.log("");
    console.log("3. List all servers:");
    console.log(
      `curl -H "x-api-key: ${result.key}" http://localhost:3001/api/v1/servers`
    );
    console.log("");
  } catch (error) {
    console.error("❌ Error creating admin API key:", error.message);
    console.error("Stack trace:", error.stack);

    // Check if it's a database connection issue
    if (error.code === "ECONNREFUSED" || error.code === "ENOTFOUND") {
      console.error("");
      console.error("💡 Database connection failed. Please check:");
      console.error("   1. PostgreSQL is running");
      console.error("   2. Database credentials in .env file");
      console.error("   3. Database exists: createdb vpn_manager");
      console.error("   4. Run migrations: npm run migrate");
    }

    process.exit(1);
  } finally {
    // Close database connection
    await db.destroy();
  }
}

if (require.main === module) {
  createAdminKey();
}

module.exports = { createAdminKey };
