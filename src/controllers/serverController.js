const VpnServer = require("../models/VpnServer");
const VpnServerService = require("../services/VpnServerService");
const BackgroundStatsService = require("../services/BackgroundStatsService");

class ServerController {
  // Create a new VPN server
  async createServer(request, reply) {
    try {
      const {
        name,
        ip_address,
        port,
        api_key,
        username,
        password,
        max_clients,
        notes,
      } = request.body;

      // Validate required fields
      if (!name || !ip_address || !api_key) {
        return reply.status(400).send({
          error: "Missing required fields: name, ip_address, api_key",
        });
      }

      // Check if server with this IP already exists
      const existingServer = await VpnServer.findByIp(ip_address);
      if (existingServer) {
        return reply.status(409).send({
          error: "Server with this IP address already exists",
        });
      }

      const serverData = {
        name,
        ip_address,
        port: port || 3000,
        api_key,
        username,
        password,
        max_clients: max_clients || 250,
        notes,
      };

      const server = await VpnServer.create(serverData);

      reply.status(201).send({
        success: true,
        server: {
          id: server.id,
          name: server.name,
          ip_address: server.ip_address,
          port: server.port,
          is_active: server.is_active,
          health_status: server.health_status,
          max_clients: server.max_clients,
          created_at: server.created_at,
        },
      });
    } catch (error) {
      console.error("Error creating server:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }

  // Get all servers
  async getAllServers(request, reply) {
    try {
      const servers = await VpnServer.findAllWithStats();

      reply.send({
        success: true,
        servers: servers.map((server) => ({
          id: server.id,
          name: server.name,
          ip_address: server.ip_address,
          port: server.port,
          is_active: server.is_active,
          health_status: server.health_status,
          max_clients: server.max_clients,
          last_health_check: server.last_health_check,
          notes: server.notes,
          stats: {
            active_configs: server.active_configs || 0,
            total_configs: server.total_configs || 0,
            total_traffic_used_gb:
              parseFloat(server.total_traffic_used_gb) || 0,
            average_traffic_per_config_gb:
              parseFloat(server.average_traffic_per_config_gb) || 0,
            available_slots: server.available_slots || server.max_clients,
            load_percentage: parseFloat(server.load_percentage) || 0,
            stats_updated_at: server.stats_updated_at,
          },
          created_at: server.created_at,
          updated_at: server.updated_at,
        })),
      });
    } catch (error) {
      console.error("Error getting all servers:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }

  // Get server by ID
  async getServerById(request, reply) {
    try {
      const { id } = request.params;
      const server = await VpnServer.findById(id);

      if (!server) {
        return reply.status(404).send({
          error: "Server not found",
        });
      }

      reply.send({
        success: true,
        server: {
          id: server.id,
          name: server.name,
          ip_address: server.ip_address,
          port: server.port,
          is_active: server.is_active,
          health_status: server.health_status,
          max_clients: server.max_clients,
          last_health_check: server.last_health_check,
          notes: server.notes,
          created_at: server.created_at,
          updated_at: server.updated_at,
        },
      });
    } catch (error) {
      console.error("Error getting server by ID:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }

  // Update server
  async updateServer(request, reply) {
    try {
      const { id } = request.params;
      const updateData = request.body;

      const server = await VpnServer.findById(id);
      if (!server) {
        return reply.status(404).send({
          error: "Server not found",
        });
      }

      // Check if IP is being changed and if it conflicts
      if (
        updateData.ip_address &&
        updateData.ip_address !== server.ip_address
      ) {
        const existingServer = await VpnServer.findByIp(updateData.ip_address);
        if (existingServer && existingServer.id !== id) {
          return reply.status(409).send({
            error: "Server with this IP address already exists",
          });
        }
      }

      const updatedServer = await VpnServer.update(id, updateData);

      reply.send({
        success: true,
        server: {
          id: updatedServer.id,
          name: updatedServer.name,
          ip_address: updatedServer.ip_address,
          port: updatedServer.port,
          is_active: updatedServer.is_active,
          health_status: updatedServer.health_status,
          max_clients: updatedServer.max_clients,
          notes: updatedServer.notes,
          updated_at: updatedServer.updated_at,
        },
      });
    } catch (error) {
      console.error("Error updating server:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }

  // Delete server
  async deleteServer(request, reply) {
    try {
      const { id } = request.params;

      const server = await VpnServer.findById(id);
      if (!server) {
        return reply.status(404).send({
          error: "Server not found",
        });
      }

      await VpnServer.delete(id);

      reply.send({
        success: true,
        message: "Server deleted successfully",
      });
    } catch (error) {
      console.error("Error deleting server:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }

  // Health check for a specific server
  async healthCheck(request, reply) {
    try {
      const { id } = request.params;

      const server = await VpnServer.findById(id);
      if (!server) {
        return reply.status(404).send({
          error: "Server not found",
        });
      }

      const result = await VpnServerService.healthCheck(server);

      reply.send({
        success: true,
        server: {
          id: server.id,
          name: server.name,
          ip_address: server.ip_address,
        },
        health_check: result,
      });
    } catch (error) {
      console.error("Error performing health check:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }

  // Get server stats
  async getServerStats(request, reply) {
    try {
      const { id } = request.params;

      const server = await VpnServer.findById(id);
      if (!server) {
        return reply.status(404).send({
          error: "Server not found",
        });
      }

      const stats = await VpnServerService.getServerStats(server);

      reply.send({
        success: true,
        server: {
          id: server.id,
          name: server.name,
          ip_address: server.ip_address,
        },
        stats: stats,
      });
    } catch (error) {
      console.error("Error getting server stats:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }

  // Update all server stats
  async updateAllServerStats(request, reply) {
    try {
      // Use background service for non-blocking updates
      await BackgroundStatsService.forceUpdate();

      reply.send({
        success: true,
        message: "Stats update initiated in background",
        note: "Stats will be updated automatically every 5 minutes",
      });
    } catch (error) {
      console.error("Error updating all server stats:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }

  // Sync config assignments
  async syncConfigAssignments(request, reply) {
    try {
      const results = await VpnServerService.syncConfigAssignments();

      reply.send({
        success: true,
        results: results,
      });
    } catch (error) {
      console.error("Error syncing config assignments:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }

  // Get background service status
  async getBackgroundServiceStatus(request, reply) {
    try {
      const status = BackgroundStatsService.getStatus();

      reply.send({
        success: true,
        background_service: status,
      });
    } catch (error) {
      console.error("Error getting background service status:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }
}

module.exports = new ServerController();
