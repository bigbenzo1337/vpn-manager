const ApiKey = require("../models/ApiKey");

class ApiKeyController {
  // Create a new API key
  async createApiKey(request, reply) {
    try {
      const { name, permissions, expires_in_days, description } = request.body;

      if (!name) {
        return reply.status(400).send({
          error: "Name is required",
        });
      }

      // Calculate expiration date if provided
      let expires_at = null;
      if (expires_in_days) {
        expires_at = new Date();
        expires_at.setDate(expires_at.getDate() + expires_in_days);
      }

      const apiKeyData = {
        name,
        permissions: permissions || [],
        expires_at,
        description,
      };

      const result = await ApiKey.create(apiKeyData);

      // Parse permissions using the helper function
      const parsedPermissions = ApiKey.parsePermissions(result.permissions);

      reply.status(201).send({
        success: true,
        api_key: {
          id: result.id,
          name: result.name,
          key: result.key, // Only returned once
          permissions: parsedPermissions,
          is_active: result.is_active,
          expires_at: result.expires_at,
          description: result.description,
          created_at: result.created_at,
        },
        message:
          "API key created successfully. Store the key securely as it won't be shown again.",
      });
    } catch (error) {
      console.error("Error creating API key:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }

  // List all API keys
  async listApiKeys(request, reply) {
    try {
      const apiKeys = await ApiKey.findAll();

      reply.send({
        success: true,
        api_keys: apiKeys.map((key) => {
          // Parse permissions using the helper function
          const parsedPermissions = ApiKey.parsePermissions(key.permissions);

          return {
            id: key.id,
            name: key.name,
            permissions: parsedPermissions,
            is_active: key.is_active,
            expires_at: key.expires_at,
            description: key.description,
            last_used: key.last_used,
            created_at: key.created_at,
            updated_at: key.updated_at,
          };
        }),
      });
    } catch (error) {
      console.error("Error listing API keys:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }

  // Get API key details
  async getApiKey(request, reply) {
    try {
      const { key_id } = request.params;

      const apiKeys = await ApiKey.findAll();
      const apiKey = apiKeys.find((key) => key.id === key_id);

      if (!apiKey) {
        return reply.status(404).send({
          error: "API key not found",
        });
      }

      // Parse permissions using the helper function
      const parsedPermissions = ApiKey.parsePermissions(apiKey.permissions);

      reply.send({
        success: true,
        api_key: {
          id: apiKey.id,
          name: apiKey.name,
          permissions: parsedPermissions,
          is_active: apiKey.is_active,
          expires_at: apiKey.expires_at,
          description: apiKey.description,
          last_used: apiKey.last_used,
          created_at: apiKey.created_at,
          updated_at: apiKey.updated_at,
        },
      });
    } catch (error) {
      console.error("Error getting API key:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }

  // Deactivate API key
  async deactivateApiKey(request, reply) {
    try {
      const { key_id } = request.params;

      const apiKeys = await ApiKey.findAll();
      const apiKey = apiKeys.find((key) => key.id === key_id);

      if (!apiKey) {
        return reply.status(404).send({
          error: "API key not found",
        });
      }

      const result = await ApiKey.deactivate(key_id);

      reply.send({
        success: true,
        message: "API key deactivated successfully",
        api_key: {
          id: result.id,
          name: result.name,
          is_active: result.is_active,
          updated_at: result.updated_at,
        },
      });
    } catch (error) {
      console.error("Error deactivating API key:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }

  // Activate API key
  async activateApiKey(request, reply) {
    try {
      const { key_id } = request.params;

      const apiKeys = await ApiKey.findAll();
      const apiKey = apiKeys.find((key) => key.id === key_id);

      if (!apiKey) {
        return reply.status(404).send({
          error: "API key not found",
        });
      }

      const result = await ApiKey.update(key_id, { is_active: true });

      reply.send({
        success: true,
        message: "API key activated successfully",
        api_key: {
          id: result.id,
          name: result.name,
          is_active: result.is_active,
          updated_at: result.updated_at,
        },
      });
    } catch (error) {
      console.error("Error activating API key:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }

  // Update API key permissions
  async updatePermissions(request, reply) {
    try {
      const { key_id } = request.params;
      const { permissions } = request.body;

      if (!permissions || !Array.isArray(permissions)) {
        return reply.status(400).send({
          error: "Permissions array is required",
        });
      }

      const apiKeys = await ApiKey.findAll();
      const apiKey = apiKeys.find((key) => key.id === key_id);

      if (!apiKey) {
        return reply.status(404).send({
          error: "API key not found",
        });
      }

      const result = await ApiKey.update(key_id, { permissions });

      // Parse permissions using the helper function
      const parsedPermissions = ApiKey.parsePermissions(result.permissions);

      reply.send({
        success: true,
        message: "API key permissions updated successfully",
        api_key: {
          id: result.id,
          name: result.name,
          permissions: parsedPermissions,
          updated_at: result.updated_at,
        },
      });
    } catch (error) {
      console.error("Error updating API key permissions:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }

  // Delete API key
  async deleteApiKey(request, reply) {
    try {
      const { key_id } = request.params;

      const apiKeys = await ApiKey.findAll();
      const apiKey = apiKeys.find((key) => key.id === key_id);

      if (!apiKey) {
        return reply.status(404).send({
          error: "API key not found",
        });
      }

      await ApiKey.delete(key_id);

      reply.send({
        success: true,
        message: "API key deleted successfully",
      });
    } catch (error) {
      console.error("Error deleting API key:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }

  // Get available permissions
  async getAvailablePermissions(request, reply) {
    try {
      const permissions = [
        "configs:read",
        "configs:write",
        "configs:delete",
        "servers:read",
        "servers:write",
        "servers:delete",
        "stats:read",
        "*", // Wildcard for all permissions
      ];

      reply.send({
        success: true,
        permissions: permissions,
      });
    } catch (error) {
      console.error("Error getting available permissions:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }
}

module.exports = new ApiKeyController();
