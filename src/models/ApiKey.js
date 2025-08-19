const db = require("../database/connection");
const crypto = require("crypto");

class ApiKey {
  constructor() {
    this.tableName = "api_keys";
  }

  // Hash API key for storage
  hashApiKey(apiKey) {
    return crypto.createHash("sha256").update(apiKey).digest("hex");
  }

  // Generate a new API key
  generateApiKey() {
    return crypto.randomBytes(32).toString("hex");
  }

  // Create a new API key
  async create(apiKeyData) {
    try {
      const apiKey = apiKeyData.key || this.generateApiKey();
      const keyHash = this.hashApiKey(apiKey);

      // Handle expires_in_days parameter
      let expires_at = apiKeyData.expires_at;
      if (apiKeyData.expires_in_days && !expires_at) {
        expires_at = new Date();
        expires_at.setDate(expires_at.getDate() + apiKeyData.expires_in_days);
      }

      const [keyRecord] = await db(this.tableName)
        .insert({
          name: apiKeyData.name,
          key_hash: keyHash,
          permissions: JSON.stringify(apiKeyData.permissions || []),
          expires_at: expires_at,
          description: apiKeyData.description,
        })
        .returning("*");

      return {
        ...keyRecord,
        key: apiKey, // Return the plain key only once
      };
    } catch (error) {
      console.error("Error creating API key:", error);
      throw error;
    }
  }

  // Find API key by hash
  async findByHash(keyHash) {
    try {
      return await db(this.tableName)
        .where("key_hash", keyHash)
        .where("is_active", true)
        .first();
    } catch (error) {
      console.error("Error finding API key by hash:", error);
      throw error;
    }
  }

  // Find API key by plain key
  async findByKey(apiKey) {
    try {
      const keyHash = this.hashApiKey(apiKey);
      return await this.findByHash(keyHash);
    } catch (error) {
      console.error("Error finding API key by key:", error);
      throw error;
    }
  }

  // Get all API keys
  async findAll() {
    try {
      return await db(this.tableName).select("*").orderBy("created_at", "desc");
    } catch (error) {
      console.error("Error finding all API keys:", error);
      throw error;
    }
  }

  // Update API key
  async update(id, updateData) {
    try {
      // Handle JSON serialization for permissions
      const updateFields = { ...updateData };
      if (updateFields.permissions) {
        updateFields.permissions = JSON.stringify(updateFields.permissions);
      }
      updateFields.updated_at = db.fn.now();

      const [keyRecord] = await db(this.tableName)
        .where("id", id)
        .update(updateFields)
        .returning("*");
      return keyRecord;
    } catch (error) {
      console.error("Error updating API key:", error);
      throw error;
    }
  }

  // Update last used timestamp
  async updateLastUsed(id) {
    try {
      const [keyRecord] = await db(this.tableName)
        .where("id", id)
        .update({
          last_used: db.fn.now(),
          updated_at: db.fn.now(),
        })
        .returning("*");
      return keyRecord;
    } catch (error) {
      console.error("Error updating API key last used:", error);
      throw error;
    }
  }

  // Deactivate API key
  async deactivate(id) {
    try {
      const [keyRecord] = await db(this.tableName)
        .where("id", id)
        .update({
          is_active: false,
          updated_at: db.fn.now(),
        })
        .returning("*");
      return keyRecord;
    } catch (error) {
      console.error("Error deactivating API key:", error);
      throw error;
    }
  }

  // Delete API key
  async delete(id) {
    try {
      return await db(this.tableName).where("id", id).del();
    } catch (error) {
      console.error("Error deleting API key:", error);
      throw error;
    }
  }

  // Get expired API keys
  async findExpired() {
    try {
      return await db(this.tableName)
        .where("is_active", true)
        .whereNotNull("expires_at")
        .where("expires_at", "<", db.fn.now());
    } catch (error) {
      console.error("Error finding expired API keys:", error);
      throw error;
    }
  }

  // Validate API key
  async validate(apiKey) {
    try {
      const keyRecord = await this.findByKey(apiKey);

      if (!keyRecord) {
        return null;
      }

      // Check if key is active
      if (!keyRecord.is_active) {
        return null;
      }

      // Check if key is expired
      if (keyRecord.expires_at && new Date(keyRecord.expires_at) < new Date()) {
        return null;
      }

      // Update last used timestamp
      await this.updateLastUsed(keyRecord.id);

      return keyRecord;
    } catch (error) {
      console.error("Error validating API key:", error);
      return null;
    }
  }

  // Parse permissions from JSON string or array
  parsePermissions(permissions) {
    if (!permissions) {
      return [];
    }

    if (typeof permissions === "string") {
      try {
        return JSON.parse(permissions);
      } catch (error) {
        console.error("Error parsing permissions JSON:", error);
        return [];
      }
    } else if (Array.isArray(permissions)) {
      return permissions;
    }

    return [];
  }

  // Check if API key has permission
  hasPermission(keyRecord, requiredPermission) {
    if (!keyRecord || !keyRecord.permissions) {
      return false;
    }

    const permissions = this.parsePermissions(keyRecord.permissions);

    // Check for exact permission or wildcard
    return (
      permissions.includes(requiredPermission) || permissions.includes("*")
    );
  }
}

module.exports = new ApiKey();
