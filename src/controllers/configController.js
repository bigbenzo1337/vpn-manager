const VpnServerService = require("../services/VpnServerService");
const ConfigAssignment = require("../models/ConfigAssignment");
const ServerStats = require("../models/ServerStats");

class ConfigController {
  // Create a new VPN config with automatic load balancing
  async createConfig(request, reply) {
    try {
      const { user_id, traffic_limit_gb, config_name } = request.body;

      if (!user_id) {
        return reply.status(400).send({
          error: "user_id is required",
        });
      }

      // Get the best server for this config using load balancing
      const bestServer = await VpnServerService.getBestServerForNewConfig();

      if (!bestServer) {
        return reply.status(503).send({
          error: "No available servers for new configuration",
          message: "All servers are either unhealthy or at capacity",
        });
      }

      // Create config data
      const configData = {
        user_id,
        traffic_limit_gb: traffic_limit_gb || null,
        config_name: config_name || `Config for ${user_id}`,
      };

      // Create the config on the selected server
      const result = await VpnServerService.createConfig(
        bestServer,
        configData
      );

      reply.status(201).send({
        success: true,
        config: {
          config_id: result.config.config_id,
          user_id: result.config.user_id,
          config_name: result.config.config_name,
          client_ip: result.config.client_ip,
          traffic_limit_gb: result.config.traffic_limit_gb,
          traffic_used_gb: result.config.traffic_used_gb,
          status: result.config.status,
          expires_at: result.config.expires_at,
          created_at: result.config.created_at,
        },
        server: {
          id: bestServer.id,
          name: bestServer.server_name,
          ip_address: bestServer.ip_address,
        },
        vpn_config: result.vpn_config,
        server_info: result.server_info,
      });
    } catch (error) {
      console.error("Error creating config:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }

  // Get all configs across all servers
  async getAllConfigs(request, reply) {
    try {
      const {
        page = 1,
        limit = 10,
        status,
        user_id,
        server_id,
      } = request.query;

      const filters = {};
      if (status) filters.status = status;
      if (user_id) filters.user_id = user_id;
      if (server_id) filters.server_id = server_id;

      const result = await ConfigAssignment.findAllPaginated(
        parseInt(page),
        parseInt(limit),
        filters
      );

      reply.send({
        success: true,
        data: result,
      });
    } catch (error) {
      console.error("Error getting all configs:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }

  // Get configs for a specific user
  async getUserConfigs(request, reply) {
    try {
      const { user_id } = request.params;
      const { page = 1, limit = 10, status } = request.query;

      let configs;
      if (status === "active") {
        configs = await ConfigAssignment.findActiveByUserId(user_id);
        reply.send({
          success: true,
          data: {
            assignments: configs,
            total: configs.length,
            page: 1,
            limit: configs.length,
            totalPages: 1,
          },
        });
      } else {
        const filters = { user_id };
        if (status) filters.status = status;

        const result = await ConfigAssignment.findAllPaginated(
          parseInt(page),
          parseInt(limit),
          filters
        );

        reply.send({
          success: true,
          data: result,
        });
      }
    } catch (error) {
      console.error("Error getting user configs:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }

  // Get config details
  async getConfigDetails(request, reply) {
    try {
      const { config_id } = request.params;

      const assignment = await ConfigAssignment.findByConfigId(config_id);
      if (!assignment) {
        return reply.status(404).send({
          error: "Configuration not found",
        });
      }

      // Get detailed config info from the actual server
      const VpnServer = require("../models/VpnServer");
      const server = await VpnServer.findById(assignment.server_id);

      if (!server) {
        return reply.status(404).send({
          error: "Server not found for this configuration",
        });
      }

      const configDetails = await VpnServerService.getConfigDetails(
        server,
        config_id
      );

      reply.send({
        success: true,
        config: {
          ...assignment,
          detailed_info: configDetails,
        },
      });
    } catch (error) {
      console.error("Error getting config details:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }

  // Update traffic limit
  async updateTrafficLimit(request, reply) {
    try {
      const { config_id } = request.params;
      const { traffic_limit_gb } = request.body;

      if (traffic_limit_gb === undefined || traffic_limit_gb < 0) {
        return reply.status(400).send({
          error: "Valid traffic_limit_gb is required",
        });
      }

      const assignment = await ConfigAssignment.findByConfigId(config_id);
      if (!assignment) {
        return reply.status(404).send({
          error: "Configuration not found",
        });
      }

      if (assignment.status !== "active") {
        return reply.status(400).send({
          error: "Cannot update traffic limit for inactive configuration",
        });
      }

      // Get server info
      const VpnServer = require("../models/VpnServer");
      const server = await VpnServer.findById(assignment.server_id);

      if (!server) {
        return reply.status(404).send({
          error: "Server not found for this configuration",
        });
      }

      // Update on the actual server
      const result = await VpnServerService.updateTrafficLimit(
        server,
        config_id,
        traffic_limit_gb
      );

      reply.send({
        success: true,
        message: "Traffic limit updated successfully",
        config: result.config,
      });
    } catch (error) {
      console.error("Error updating traffic limit:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }

  // Revoke config
  async revokeConfig(request, reply) {
    try {
      const { config_id } = request.params;
      const { reason } = request.body;

      const assignment = await ConfigAssignment.findByConfigId(config_id);
      if (!assignment) {
        return reply.status(404).send({
          error: "Configuration not found",
        });
      }

      if (assignment.status !== "active") {
        return reply.status(400).send({
          error: "Configuration is already inactive",
        });
      }

      // Get server info
      const VpnServer = require("../models/VpnServer");
      const server = await VpnServer.findById(assignment.server_id);

      if (!server) {
        return reply.status(404).send({
          error: "Server not found for this configuration",
        });
      }

      // Revoke on the actual server
      const result = await VpnServerService.revokeConfig(
        server,
        config_id,
        reason
      );

      reply.send({
        success: true,
        message: "Configuration revoked successfully",
        config: result.config,
      });
    } catch (error) {
      console.error("Error revoking config:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }

  // Download config
  async downloadConfig(request, reply) {
    try {
      const { config_id } = request.params;
      const { format = "json" } = request.query;

      const assignment = await ConfigAssignment.findByConfigId(config_id);
      if (!assignment) {
        return reply.status(404).send({
          error: "Configuration not found",
        });
      }

      if (assignment.status !== "active") {
        return reply.status(400).send({
          error: "Cannot download inactive configuration",
        });
      }

      // Get server info
      const VpnServer = require("../models/VpnServer");
      const server = await VpnServer.findById(assignment.server_id);

      if (!server) {
        return reply.status(404).send({
          error: "Server not found for this configuration",
        });
      }

      const configData = await VpnServerService.downloadConfig(
        server,
        config_id,
        format
      );

      // Set appropriate headers based on format
      // const filename = `vpn-config-${config_id}.${format}`;
      // reply.header("Content-Disposition", `attachment; filename="${filename}"`);
      // reply.header(
      //   "Content-Type",
      //   format === "json" ? "application/json" : "text/plain"
      // );

      // Send the raw config data directly
      reply.send(configData);
    } catch (error) {
      console.error("Error downloading config:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }

  // Get system overview stats
  async getSystemStats(request, reply) {
    try {
      const systemStats = await ServerStats.getSystemStats();

      reply.send({
        success: true,
        stats: systemStats,
      });
    } catch (error) {
      console.error("Error getting system stats:", error);
      reply.status(500).send({
        error: "Internal server error",
        message: error.message,
      });
    }
  }
}

module.exports = new ConfigController();
