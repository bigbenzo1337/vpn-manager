const db = require("../database/connection");

class VpnServer {
  constructor() {
    this.tableName = "vpn_servers";
  }

  // Create a new VPN server
  async create(serverData) {
    try {
      const [server] = await db(this.tableName)
        .insert(serverData)
        .returning("*");
      return server;
    } catch (error) {
      console.error("Error creating VPN server:", error);
      throw error;
    }
  }

  // Find server by ID
  async findById(id) {
    try {
      return await db(this.tableName).where("id", id).first();
    } catch (error) {
      console.error("Error finding VPN server by ID:", error);
      throw error;
    }
  }

  // Find server by IP address
  async findByIp(ipAddress) {
    try {
      return await db(this.tableName).where("ip_address", ipAddress).first();
    } catch (error) {
      console.error("Error finding VPN server by IP:", error);
      throw error;
    }
  }

  // Get all active servers
  async findActive() {
    try {
      return await db(this.tableName).where("is_active", true).orderBy("name");
    } catch (error) {
      console.error("Error finding active VPN servers:", error);
      throw error;
    }
  }

  // Get all servers with their stats
  async findAllWithStats() {
    try {
      return await db(this.tableName)
        .leftJoin("server_stats", "vpn_servers.id", "server_stats.server_id")
        .select(
          "vpn_servers.*",
          "server_stats.active_configs",
          "server_stats.total_configs",
          "server_stats.total_traffic_used_gb",
          "server_stats.average_traffic_per_config_gb",
          "server_stats.available_slots",
          "server_stats.load_percentage",
          "server_stats.stats_updated_at"
        )
        .orderBy("vpn_servers.name");
    } catch (error) {
      console.error("Error finding VPN servers with stats:", error);
      throw error;
    }
  }

  // Update server
  async update(id, updateData) {
    try {
      const [server] = await db(this.tableName)
        .where("id", id)
        .update(updateData)
        .returning("*");
      return server;
    } catch (error) {
      console.error("Error updating VPN server:", error);
      throw error;
    }
  }

  // Update health status
  async updateHealthStatus(id, healthStatus, lastHealthCheck = null) {
    try {
      const updateData = {
        health_status: healthStatus,
        updated_at: db.fn.now(),
      };

      if (lastHealthCheck) {
        updateData.last_health_check = lastHealthCheck;
      }

      const [server] = await db(this.tableName)
        .where("id", id)
        .update(updateData)
        .returning("*");
      return server;
    } catch (error) {
      console.error("Error updating VPN server health status:", error);
      throw error;
    }
  }

  // Delete server
  async delete(id) {
    try {
      return await db(this.tableName).where("id", id).del();
    } catch (error) {
      console.error("Error deleting VPN server:", error);
      throw error;
    }
  }

  // Get servers suitable for load balancing (active and healthy)
  async findLoadBalancingCandidates() {
    try {
      return await db(this.tableName)
        .leftJoin("server_stats", "vpn_servers.id", "server_stats.server_id")
        .select(
          "vpn_servers.*",
          "server_stats.active_configs",
          "server_stats.available_slots",
          "server_stats.load_percentage",
          "server_stats.stats_updated_at"
        )
        .where("vpn_servers.is_active", true)
        .where("vpn_servers.health_status", "healthy")
        .orderBy("server_stats.load_percentage", "asc") // Least loaded first
        .orderBy("server_stats.available_slots", "desc"); // Most available slots first
    } catch (error) {
      console.error("Error finding load balancing candidates:", error);
      throw error;
    }
  }

  // Count total active servers
  async countActive() {
    try {
      const result = await db(this.tableName)
        .count("* as count")
        .where("is_active", true)
        .first();
      return parseInt(result.count);
    } catch (error) {
      console.error("Error counting active VPN servers:", error);
      throw error;
    }
  }
}

module.exports = new VpnServer();
