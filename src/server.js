require("dotenv").config();
const fastify = require("fastify")({
  logger: {
    level: process.env.LOG_LEVEL || "info",
    transport:
      process.env.NODE_ENV === "development"
        ? {
            target: "pino-pretty",
            options: {
              translateTime: "HH:MM:ss Z",
              ignore: "pid,hostname",
            },
          }
        : undefined,
  },
});

const serverController = require("./controllers/serverController");
const configController = require("./controllers/configController");
const apiKeyController = require("./controllers/apiKeyController");
const authMiddleware = require("./middleware/authMiddleware");
const BackgroundStatsService = require("./services/BackgroundStatsService");

// Setup server
async function setupServer() {
  // CORS
  await fastify.register(require("@fastify/cors"), {
    origin: true, // Configure specific domains in production
  });

  // Helmet for security
  await fastify.register(require("@fastify/helmet"));

  // Rate limiting
  await fastify.register(require("@fastify/rate-limit"), {
    max: parseInt(process.env.RATE_LIMIT_MAX) || 100,
    timeWindow: parseInt(process.env.RATE_LIMIT_WINDOW) || 900000, // 15 minutes
  });

  // Health check endpoint
  fastify.get("/health", async (request, reply) => {
    return {
      status: "healthy",
      service: "vpn-manager",
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    };
  });

  // API prefix
  const apiPrefix = process.env.API_PREFIX || "/api/v1";

  // API Key management routes (require admin authentication)
  fastify.register(
    async function (fastify) {
      // Add authentication middleware for all routes in this group
      fastify.addHook("preHandler", authMiddleware.authenticate("admin:keys"));
      fastify.addHook("preHandler", authMiddleware.rateLimit(50, 900000)); // 50 requests per 15 minutes

      // Create new API key
      fastify.post(
        "/api-keys",
        {
          schema: {
            body: {
              type: "object",
              required: ["name"],
              properties: {
                name: { type: "string", minLength: 1 },
                permissions: {
                  type: "array",
                  items: { type: "string" },
                },
                expires_in_days: { type: "integer", minimum: 1, maximum: 365 },
                description: { type: "string" },
              },
            },
          },
        },
        apiKeyController.createApiKey.bind(apiKeyController)
      );

      // List all API keys
      fastify.get(
        "/api-keys",
        apiKeyController.listApiKeys.bind(apiKeyController)
      );

      // Get API key details
      fastify.get(
        "/api-keys/:key_id",
        {
          schema: {
            params: {
              type: "object",
              properties: {
                key_id: { type: "string", format: "uuid" },
              },
            },
          },
        },
        apiKeyController.getApiKey.bind(apiKeyController)
      );

      // Deactivate API key
      fastify.patch(
        "/api-keys/:key_id/deactivate",
        {
          schema: {
            params: {
              type: "object",
              properties: {
                key_id: { type: "string", format: "uuid" },
              },
            },
          },
        },
        apiKeyController.deactivateApiKey.bind(apiKeyController)
      );

      // Activate API key
      fastify.patch(
        "/api-keys/:key_id/activate",
        {
          schema: {
            params: {
              type: "object",
              properties: {
                key_id: { type: "string", format: "uuid" },
              },
            },
          },
        },
        apiKeyController.activateApiKey.bind(apiKeyController)
      );

      // Update API key permissions
      fastify.patch(
        "/api-keys/:key_id/permissions",
        {
          schema: {
            params: {
              type: "object",
              properties: {
                key_id: { type: "string", format: "uuid" },
              },
            },
            body: {
              type: "object",
              required: ["permissions"],
              properties: {
                permissions: {
                  type: "array",
                  items: { type: "string" },
                },
              },
            },
          },
        },
        apiKeyController.updatePermissions.bind(apiKeyController)
      );

      // Delete API key
      fastify.delete(
        "/api-keys/:key_id",
        {
          schema: {
            params: {
              type: "object",
              properties: {
                key_id: { type: "string", format: "uuid" },
              },
            },
          },
        },
        apiKeyController.deleteApiKey.bind(apiKeyController)
      );

      // Get available permissions
      fastify.get(
        "/permissions",
        apiKeyController.getAvailablePermissions.bind(apiKeyController)
      );
    },
    { prefix: apiPrefix }
  );

  // Server management routes (require authentication)
  fastify.register(
    async function (fastify) {
      // Add authentication middleware for all routes in this group
      fastify.addHook("preHandler", authMiddleware.authenticate());
      fastify.addHook("preHandler", authMiddleware.rateLimit(100, 900000)); // 100 requests per 15 minutes

      // Create new VPN server
      fastify.post(
        "/servers",
        {
          preHandler: authMiddleware.authenticate("servers:write"),
          schema: {
            body: {
              type: "object",
              required: ["name", "ip_address", "api_key"],
              properties: {
                name: { type: "string", minLength: 1 },
                ip_address: { type: "string", format: "ipv4" },
                port: { type: "integer", minimum: 1, maximum: 65535 },
                api_key: { type: "string", minLength: 1 },
                username: { type: "string" },
                password: { type: "string" },
                max_clients: { type: "integer", minimum: 1, maximum: 1000 },
                notes: { type: "string" },
              },
            },
          },
        },
        serverController.createServer.bind(serverController)
      );

      // Get all servers
      fastify.get(
        "/servers",
        {
          preHandler: authMiddleware.authenticate("servers:read"),
        },
        serverController.getAllServers.bind(serverController)
      );

      // Get server by ID
      fastify.get(
        "/servers/:id",
        {
          preHandler: authMiddleware.authenticate("servers:read"),
          schema: {
            params: {
              type: "object",
              properties: {
                id: { type: "string", format: "uuid" },
              },
            },
          },
        },
        serverController.getServerById.bind(serverController)
      );

      // Update server
      fastify.put(
        "/servers/:id",
        {
          preHandler: authMiddleware.authenticate("servers:write"),
          schema: {
            params: {
              type: "object",
              properties: {
                id: { type: "string", format: "uuid" },
              },
            },
            body: {
              type: "object",
              properties: {
                name: { type: "string", minLength: 1 },
                ip_address: { type: "string", format: "ipv4" },
                port: { type: "integer", minimum: 1, maximum: 65535 },
                api_key: { type: "string", minLength: 1 },
                username: { type: "string" },
                password: { type: "string" },
                max_clients: { type: "integer", minimum: 1, maximum: 1000 },
                is_active: { type: "boolean" },
                notes: { type: "string" },
              },
            },
          },
        },
        serverController.updateServer.bind(serverController)
      );

      // Delete server
      fastify.delete(
        "/servers/:id",
        {
          preHandler: authMiddleware.authenticate("servers:delete"),
          schema: {
            params: {
              type: "object",
              properties: {
                id: { type: "string", format: "uuid" },
              },
            },
          },
        },
        serverController.deleteServer.bind(serverController)
      );

      // Health check for specific server
      fastify.get(
        "/servers/:id/health",
        {
          preHandler: authMiddleware.authenticate("servers:read"),
          schema: {
            params: {
              type: "object",
              properties: {
                id: { type: "string", format: "uuid" },
              },
            },
          },
        },
        serverController.healthCheck.bind(serverController)
      );

      // Get server stats
      fastify.get(
        "/servers/:id/stats",
        {
          preHandler: authMiddleware.authenticate("servers:read"),
          schema: {
            params: {
              type: "object",
              properties: {
                id: { type: "string", format: "uuid" },
              },
            },
          },
        },
        serverController.getServerStats.bind(serverController)
      );

      // Update all server stats
      fastify.post(
        "/servers/stats/update",
        {
          preHandler: authMiddleware.authenticate("servers:read"),
        },
        serverController.updateAllServerStats.bind(serverController)
      );

      // Sync config assignments
      fastify.post(
        "/servers/sync",
        {
          preHandler: authMiddleware.authenticate("servers:read"),
        },
        serverController.syncConfigAssignments.bind(serverController)
      );

      // Get background service status
      fastify.get(
        "/servers/background-status",
        {
          preHandler: authMiddleware.authenticate("servers:read"),
        },
        serverController.getBackgroundServiceStatus.bind(serverController)
      );
    },
    { prefix: apiPrefix }
  );

  // Config management routes (require authentication)
  fastify.register(
    async function (fastify) {
      // Add authentication middleware for all routes in this group
      fastify.addHook("preHandler", authMiddleware.authenticate());
      fastify.addHook("preHandler", authMiddleware.rateLimit(200, 900000)); // 200 requests per 15 minutes

      // Create new config with load balancing
      fastify.post(
        "/configs",
        {
          preHandler: authMiddleware.authenticate("configs:write"),
          schema: {
            body: {
              type: "object",
              required: ["user_id"],
              properties: {
                user_id: { type: "string", minLength: 1 },
                traffic_limit_gb: { type: "number", minimum: 0 },
                config_name: { type: "string", minLength: 1, maxLength: 255 },
              },
            },
          },
        },
        configController.createConfig.bind(configController)
      );

      // Get all configs
      fastify.get(
        "/configs",
        {
          preHandler: authMiddleware.authenticate("configs:read"),
          schema: {
            querystring: {
              type: "object",
              properties: {
                page: { type: "integer", minimum: 1 },
                limit: { type: "integer", minimum: 1, maximum: 100 },
                status: {
                  type: "string",
                  enum: ["active", "revoked", "expired"],
                },
                user_id: { type: "string" },
                server_id: { type: "string", format: "uuid" },
              },
            },
          },
        },
        configController.getAllConfigs.bind(configController)
      );

      // Get configs for specific user
      fastify.get(
        "/users/:user_id/configs",
        {
          preHandler: authMiddleware.authenticate("configs:read"),
          schema: {
            params: {
              type: "object",
              properties: {
                user_id: { type: "string" },
              },
            },
            querystring: {
              type: "object",
              properties: {
                page: { type: "integer", minimum: 1 },
                limit: { type: "integer", minimum: 1, maximum: 100 },
                status: {
                  type: "string",
                  enum: ["active", "revoked", "expired"],
                },
              },
            },
          },
        },
        configController.getUserConfigs.bind(configController)
      );

      // Get config details
      fastify.get(
        "/configs/:config_id",
        {
          preHandler: authMiddleware.authenticate("configs:read"),
          schema: {
            params: {
              type: "object",
              properties: {
                config_id: { type: "string" },
              },
            },
          },
        },
        configController.getConfigDetails.bind(configController)
      );

      // Update traffic limit
      fastify.patch(
        "/configs/:config_id/traffic-limit",
        {
          preHandler: authMiddleware.authenticate("configs:write"),
          schema: {
            params: {
              type: "object",
              properties: {
                config_id: { type: "string" },
              },
            },
            body: {
              type: "object",
              required: ["traffic_limit_gb"],
              properties: {
                traffic_limit_gb: { type: "number", minimum: 0 },
              },
            },
          },
        },
        configController.updateTrafficLimit.bind(configController)
      );

      // Revoke config
      fastify.delete(
        "/configs/:config_id",
        {
          preHandler: authMiddleware.authenticate("configs:delete"),
          schema: {
            params: {
              type: "object",
              properties: {
                config_id: { type: "string" },
              },
            },
            body: {
              type: "object",
              properties: {
                reason: { type: "string", maxLength: 500 },
              },
            },
          },
        },
        configController.revokeConfig.bind(configController)
      );

      // Download config
      fastify.get(
        "/configs/:config_id/download",
        {
          preHandler: authMiddleware.authenticate("configs:read"),
          schema: {
            params: {
              type: "object",
              properties: {
                config_id: { type: "string" },
              },
            },
            querystring: {
              type: "object",
              properties: {
                format: { type: "string", enum: ["json", "conf", "vpn"] },
              },
            },
          },
        },
        configController.downloadConfig.bind(configController)
      );

      // Get system stats
      fastify.get(
        "/stats",
        {
          preHandler: authMiddleware.authenticate("stats:read"),
        },
        configController.getSystemStats.bind(configController)
      );
    },
    { prefix: apiPrefix }
  );

  // Global error handler
  fastify.setErrorHandler(function (error, request, reply) {
    this.log.error(error);

    // Validation errors
    if (error.validation) {
      reply.status(400).send({
        error: "Validation failed",
        details: error.validation,
      });
      return;
    }

    // Rate limit errors
    if (error.statusCode === 429) {
      reply.status(429).send({
        error: "Too many requests",
        message: "Rate limit exceeded",
      });
      return;
    }

    // General errors
    reply.status(error.statusCode || 500).send({
      error: error.message || "Internal server error",
    });
  });

  // 404 handler
  fastify.setNotFoundHandler(function (request, reply) {
    reply.status(404).send({
      error: "Route not found",
      path: request.url,
    });
  });

  return fastify;
}

// Start server
async function start() {
  try {
    const server = await setupServer();

    const host = process.env.HOST || "0.0.0.0";
    const port = process.env.PORT || 3001; // Different port from vpn-service

    // Start background stats service (singleton)
    BackgroundStatsService.start(5); // Update every 5 minutes

    await server.listen({ port, host });
    console.log(`🚀 VPN Manager Service started on ${host}:${port}`);
    console.log(
      `📋 API Documentation: http://${host}:${port}${
        process.env.API_PREFIX || "/api/v1"
      }`
    );
    console.log(`❤️  Health Check: http://${host}:${port}/health`);
    console.log(`🔄 Background stats service started (5-minute intervals)`);
  } catch (error) {
    console.error("Error starting server:", error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on("SIGINT", async () => {
  console.log("\n🛑 Shutting down gracefully...");
  await fastify.close();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  console.log("\n🛑 Shutting down gracefully...");
  await fastify.close();
  process.exit(0);
});

if (require.main === module) {
  start();
}

module.exports = { setupServer };
