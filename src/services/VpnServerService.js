const axios = require("axios");
const VpnServer = require("../models/VpnServer");
const ServerStats = require("../models/ServerStats");
const ConfigAssignment = require("../models/ConfigAssignment");

class VpnServerService {
  constructor() {
    if (VpnServerService.instance) {
      return VpnServerService.instance;
    }
    this.timeout = 10000; // 10 seconds timeout
    VpnServerService.instance = this;
  }

  // Create HTTP client for a specific VPN server
  createHttpClient(server) {
    // const baseURL = `http://${server.ip_address}:${server.port}/vpn`;
    const baseURL = `https://api.bet4winstage.xyz/vpn`;

    return axios.create({
      baseURL,
      timeout: this.timeout,
      headers: {
        "x-api-key": server.api_key,
        "Content-Type": "application/json",
      },
    });
  }

  // Health check for a VPN server
  async healthCheck(server) {
    try {
      const client = this.createHttpClient(server);
      const response = await client.get("/health");

      if (response.status === 200) {
        await VpnServer.updateHealthStatus(server.id, "healthy", new Date());
        return { healthy: true, response: response.data };
      } else {
        await VpnServer.updateHealthStatus(server.id, "unhealthy", new Date());
        return { healthy: false, error: "Invalid response status" };
      }
    } catch (error) {
      console.error(
        `Health check failed for server ${server.name} (${server.ip_address}):`,
        error.message
      );
      await VpnServer.updateHealthStatus(server.id, "unhealthy", new Date());
      return { healthy: false, error: error.message };
    }
  }

  // Get stats from a VPN server
  async getServerStats(server) {
    try {
      const client = this.createHttpClient(server);
      const response = await client.get("/api/v1/stats/overview");

      if (response.status === 200 && response.data.success) {
        // Update stats in our database
        await ServerStats.updateFromVpnService(server.id, response.data.data);
        return response.data.data;
      } else {
        throw new Error("Invalid response from VPN server");
      }
    } catch (error) {
      console.error(
        `Failed to get stats from server ${server.name} (${server.ip_address}):`,
        error.message
      );
      throw error;
    }
  }

  // Get all configs from a VPN server
  async getServerConfigs(server, filters = {}) {
    try {
      const client = this.createHttpClient(server);
      const params = new URLSearchParams();

      if (filters.page) params.append("page", filters.page);
      if (filters.limit) params.append("limit", filters.limit);
      if (filters.status) params.append("status", filters.status);
      if (filters.user_id) params.append("user_id", filters.user_id);

      const url = `/api/v1/configs${
        params.toString() ? "?" + params.toString() : ""
      }`;
      const response = await client.get(url);

      if (response.status === 200 && response.data.success) {
        return response.data.data;
      } else {
        throw new Error("Invalid response from VPN server");
      }
    } catch (error) {
      console.error(
        `Failed to get configs from server ${server.name} (${server.ip_address}):`,
        error.message
      );
      throw error;
    }
  }

  // Create a new config on a specific VPN server
  async createConfig(server, configData) {
    try {
      const client = this.createHttpClient(server);
      const response = await client.post("/api/v1/configs", configData);

      if (response.status === 201 && response.data.success) {
        // Create assignment record
        const assignmentData = {
          server_id: server.server_id,
          config_id: response.data.config.config_id,
          user_id: configData.user_id,
          config_name: response.data.config.config_name,
          client_ip: response.data.config.client_ip,
          traffic_limit_gb: response.data.config.traffic_limit_gb,
          status: response.data.config.status,
          expires_at: response.data.config.expires_at,
        };

        await ConfigAssignment.create(assignmentData);

        return response.data;
      } else {
        throw new Error("Invalid response from VPN server");
      }
    } catch (error) {
      console.error(
        `Failed to create config on server ${server.name} (${server.ip_address}):`,
        error.message
      );
      throw error;
    }
  }

  // Revoke a config on a specific VPN server
  async revokeConfig(server, configId, reason = "Manual revocation") {
    try {
      const client = this.createHttpClient(server);
      const response = await client.delete(`/api/v1/configs/${configId}`, {
        data: { reason },
      });

      if (response.status === 200 && response.data.success) {
        // Update assignment record
        await ConfigAssignment.revoke(configId, reason);
        return response.data;
      } else {
        throw new Error("Invalid response from VPN server");
      }
    } catch (error) {
      console.error(
        `Failed to revoke config ${configId} on server ${server.name} (${server.ip_address}):`,
        error.message
      );
      throw error;
    }
  }

  // Get config details from a specific VPN server
  async getConfigDetails(server, configId) {
    try {
      const client = this.createHttpClient(server);
      const response = await client.get(`/api/v1/configs/${configId}`);

      if (response.status === 200 && response.data.success) {
        return response.data.config;
      } else {
        throw new Error("Invalid response from VPN server");
      }
    } catch (error) {
      console.error(
        `Failed to get config details for ${configId} on server ${server.name} (${server.ip_address}):`,
        error.message
      );
      throw error;
    }
  }

  // Update traffic limit for a config
  async updateTrafficLimit(server, configId, trafficLimitGb) {
    try {
      const client = this.createHttpClient(server);
      const response = await client.patch(
        `/api/v1/configs/${configId}/traffic-limit`,
        {
          traffic_limit_gb: trafficLimitGb,
        }
      );

      if (response.status === 200 && response.data.success) {
        // Update assignment record
        await ConfigAssignment.updateByConfigId(configId, {
          traffic_limit_gb: trafficLimitGb,
        });
        return response.data;
      } else {
        throw new Error("Invalid response from VPN server");
      }
    } catch (error) {
      console.error(
        `Failed to update traffic limit for config ${configId} on server ${server.name} (${server.ip_address}):`,
        error.message
      );
      throw error;
    }
  }

  // Download config file
  async downloadConfig(server, configId, format = "json") {
    try {
      const client = this.createHttpClient(server);
      const response = await client.get(
        `/api/v1/configs/${configId}/download?format=${format}`
      );

      const result = await response.data;
      return result;
    } catch (error) {
      console.error(
        `Failed to download config ${configId} from server ${server.name} (${server.ip_address}):`,
        error.message
      );
      throw error;
    }
  }

  // Load balancing: Get the best server for a new config
  async getBestServerForNewConfig() {
    try {
      // Get load balancing candidates
      const candidates = await ServerStats.getLoadBalancingCandidates(5);

      if (candidates.length === 0) {
        // Check if there are any active servers at all
        const activeServers = await VpnServer.findActive();
        if (activeServers.length === 0) {
          throw new Error(
            "No VPN servers configured. Please add VPN servers first."
          );
        } else {
          // If we have servers but no stats, just pick the first active server
          console.log(
            "No stats available, using first available server for load balancing"
          );
          return {
            server_id: activeServers[0].id,
            server_name: activeServers[0].name,
            ip_address: activeServers[0].ip_address,
            port: activeServers[0].port,
            api_key: activeServers[0].api_key,
            max_clients: activeServers[0].max_clients,
            health_status: activeServers[0].health_status,
            active_configs: 0,
            total_configs: 0,
            total_traffic_used_gb: 0,
            average_traffic_per_config_gb: 0,
            available_slots: activeServers[0].max_clients,
            load_percentage: 0,
          };
        }
      }

      // Return the least loaded server
      return candidates[0];
    } catch (error) {
      console.error("Error getting best server for new config:", error.message);
      throw error;
    }
  }

  // Update stats for all servers
  async updateAllServerStats() {
    try {
      const servers = await VpnServer.findActive();
      const results = [];

      for (const server of servers) {
        try {
          // First do a health check
          const healthResult = await this.healthCheck(server);

          if (healthResult.healthy) {
            // Get stats if healthy
            const stats = await this.getServerStats(server);
            results.push({
              server: server.name,
              status: "success",
              stats: stats,
            });
          } else {
            results.push({
              server: server.name,
              status: "unhealthy",
              error: healthResult.error,
            });
          }
        } catch (error) {
          results.push({
            server: server.name,
            status: "error",
            error: error.message,
          });
        }
      }

      return results;
    } catch (error) {
      console.error("Error updating all server stats:", error.message);
      throw error;
    }
  }

  // Sync config assignments with actual server configs
  async syncConfigAssignments() {
    try {
      const servers = await VpnServer.findActive();
      const results = [];

      for (const server of servers) {
        try {
          // Get all configs from the server
          const serverConfigs = await this.getServerConfigs(server, {
            limit: 100,
          });
          const serverConfigIds = new Set(
            serverConfigs.configs.map((c) => c.config_id)
          );

          // Get our assignments for this server
          const ourAssignments = await ConfigAssignment.findByServerId(
            server.id
          );
          const ourConfigIds = new Set(ourAssignments.map((a) => a.config_id));

          // Find configs that exist on server but not in our database
          const missingInOurDb = [...serverConfigIds].filter(
            (id) => !ourConfigIds.has(id)
          );

          // Find configs that exist in our database but not on server
          const missingOnServer = [...ourConfigIds].filter(
            (id) => !serverConfigIds.has(id)
          );

          // Create missing assignments
          for (const configId of missingInOurDb) {
            const configDetails = serverConfigs.configs.find(
              (c) => c.config_id === configId
            );
            if (configDetails) {
              await ConfigAssignment.create({
                server_id: server.id,
                config_id: configId,
                user_id: configDetails.user_id,
                config_name: configDetails.config_name,
                client_ip: configDetails.client_ip,
                traffic_limit_gb: configDetails.traffic_limit_gb,
                traffic_used_gb: configDetails.traffic_used_gb,
                status: configDetails.status,
                expires_at: configDetails.expires_at,
              });
            }
          }

          // Mark missing configs as revoked
          for (const configId of missingOnServer) {
            await ConfigAssignment.revoke(
              configId,
              "Config not found on server during sync"
            );
          }

          results.push({
            server: server.name,
            status: "success",
            missingInOurDb: missingInOurDb.length,
            missingOnServer: missingOnServer.length,
          });
        } catch (error) {
          results.push({
            server: server.name,
            status: "error",
            error: error.message,
          });
        }
      }

      return results;
    } catch (error) {
      console.error("Error syncing config assignments:", error.message);
      throw error;
    }
  }
}

// Create and export singleton instance
const instance = new VpnServerService();
module.exports = instance;
