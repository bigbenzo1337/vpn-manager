const ApiKey = require("../models/ApiKey");

class AuthMiddleware {
  constructor() {
    // Load API keys from environment for backward compatibility
    this.loadEnvironmentApiKeys();
  }

  // Load API keys from environment (for backward compatibility)
  loadEnvironmentApiKeys() {
    this.envApiKeys = new Map();
    const apiKey = process.env.B4W_BACKEND_API_KEY;
    if (apiKey) {
      this.envApiKeys.set(apiKey, {
        name: "b4w-backend",
        permissions: [
          "configs:read",
          "configs:write",
          "configs:delete",
          "servers:read",
          "servers:write",
          "servers:delete",
          "stats:read",
        ],
        created_at: new Date(),
        last_used: null,
      });
    }
  }

  // Validate API key (check both database and environment)
  async validateApiKey(apiKey) {
    if (!apiKey) {
      return null;
    }

    // First check database
    try {
      const dbKeyData = await ApiKey.validate(apiKey);
      if (dbKeyData) {
        return {
          name: dbKeyData.name,
          permissions: dbKeyData.permissions,
          created_at: dbKeyData.created_at,
          last_used: dbKeyData.last_used,
          source: "database",
        };
      }
    } catch (error) {
      console.error("Error validating API key from database:", error);
    }

    // Fallback to environment keys (for backward compatibility)
    const envKeyData = this.envApiKeys.get(apiKey);
    if (envKeyData) {
      // Update last used timestamp
      envKeyData.last_used = new Date();
      this.envApiKeys.set(apiKey, envKeyData);

      return {
        ...envKeyData,
        source: "environment",
      };
    }

    return null;
  }

  // Check if API key has required permissions
  hasPermission(keyData, requiredPermission) {
    if (!keyData || !keyData.permissions) {
      return false;
    }

    const permissions = Array.isArray(keyData.permissions)
      ? keyData.permissions
      : [];

    // Check for exact permission or wildcard
    return (
      permissions.includes(requiredPermission) || permissions.includes("*")
    );
  }

  // Main authentication middleware
  authenticate(requiredPermission = null) {
    return async (request, reply) => {
      try {
        // Get API key from headers
        const apiKey =
          request.headers["x-api-key"] ||
          request.headers["authorization"]?.replace("Bearer ", "");

        if (!apiKey) {
          return reply.status(401).send({
            error: "Authentication required",
            message: "API key is missing",
          });
        }

        // Validate API key
        const keyData = await this.validateApiKey(apiKey);
        if (!keyData) {
          return reply.status(401).send({
            error: "Authentication failed",
            message: "Invalid API key",
          });
        }

        // Check permissions if required
        if (
          requiredPermission &&
          !this.hasPermission(keyData, requiredPermission)
        ) {
          return reply.status(403).send({
            error: "Insufficient permissions",
            message: `Permission '${requiredPermission}' is required`,
          });
        }

        // Add authentication info to request
        request.auth = {
          apiKey: apiKey,
          keyData: keyData,
          authenticated: true,
        };

        // Log API usage
        this.logApiUsage(request, keyData);
      } catch (error) {
        console.error("Authentication error:", error);
        return reply.status(500).send({
          error: "Authentication error",
          message: "Internal server error during authentication",
        });
      }
    };
  }

  // Log API usage for monitoring
  logApiUsage(request, keyData) {
    const logData = {
      timestamp: new Date().toISOString(),
      method: request.method,
      url: request.url,
      apiKey: keyData.name,
      source: keyData.source,
      userAgent: request.headers["user-agent"],
      ip: request.ip || request.connection.remoteAddress,
    };

    // In production, you might want to store this in a database
    console.log("API Usage:", logData);
  }

  // Rate limiting middleware
  rateLimit(maxRequests = 100, windowMs = 900000) {
    // 15 minutes default
    const requests = new Map();

    return async (request, reply) => {
      const apiKey = request.headers["x-api-key"];
      if (!apiKey) {
        return; // Let the auth middleware handle missing API key
      }

      const now = Date.now();
      const windowStart = now - windowMs;

      // Get or create request tracking for this API key
      if (!requests.has(apiKey)) {
        requests.set(apiKey, []);
      }

      const keyRequests = requests.get(apiKey);

      // Remove old requests outside the window
      const validRequests = keyRequests.filter(
        (timestamp) => timestamp > windowStart
      );
      requests.set(apiKey, validRequests);

      // Check if rate limit exceeded
      if (validRequests.length >= maxRequests) {
        return reply.status(429).send({
          error: "Rate limit exceeded",
          message: `Too many requests. Limit: ${maxRequests} requests per ${
            windowMs / 1000 / 60
          } minutes`,
        });
      }

      // Add current request
      validRequests.push(now);
      requests.set(apiKey, validRequests);
    };
  }

  // IP whitelist middleware
  ipWhitelist(allowedIPs = []) {
    return async (request, reply) => {
      const clientIP =
        request.ip ||
        request.connection.remoteAddress ||
        request.headers["x-forwarded-for"]?.split(",")[0];

      // If no IPs are specified, allow all (for development)
      if (allowedIPs.length === 0) {
        return;
      }

      if (!allowedIPs.includes(clientIP)) {
        return reply.status(403).send({
          error: "Access denied",
          message: "IP address not in whitelist",
        });
      }
    };
  }

  // Request validation middleware
  validateRequest() {
    return async (request, reply) => {
      // Check for required headers
      const requiredHeaders = ["x-api-key"];

      for (const header of requiredHeaders) {
        if (!request.headers[header]) {
          return reply.status(400).send({
            error: "Bad request",
            message: `Missing required header: ${header}`,
          });
        }
      }

      // Validate content type for POST/PUT requests
      if (["POST", "PUT", "PATCH"].includes(request.method)) {
        const contentType = request.headers["content-type"];
        if (!contentType || !contentType.includes("application/json")) {
          return reply.status(400).send({
            error: "Bad request",
            message: "Content-Type must be application/json",
          });
        }
      }
    };
  }
}

module.exports = new AuthMiddleware();
