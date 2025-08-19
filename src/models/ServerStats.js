const db = require("../database/connection");

class ServerStats {
  constructor() {
    this.tableName = "server_stats";
  }

  // Create or update server stats
  async upsert(serverId, statsData) {
    try {
      const existing = await db(this.tableName)
        .where("server_id", serverId)
        .first();

      if (existing) {
        const [stats] = await db(this.tableName)
          .where("server_id", serverId)
          .update({
            ...statsData,
            stats_updated_at: db.fn.now(),
            updated_at: db.fn.now(),
          })
          .returning("*");
        return stats;
      } else {
        const [stats] = await db(this.tableName)
          .insert({
            server_id: serverId,
            ...statsData,
            stats_updated_at: db.fn.now(),
          })
          .returning("*");
        return stats;
      }
    } catch (error) {
      console.error("Error upserting server stats:", error);
      throw error;
    }
  }

  // Get stats by server ID
  async findByServerId(serverId) {
    try {
      return await db(this.tableName).where("server_id", serverId).first();
    } catch (error) {
      console.error("Error finding server stats by server ID:", error);
      throw error;
    }
  }

  // Get all stats
  async findAll() {
    try {
      return await db(this.tableName)
        .join("vpn_servers", "server_stats.server_id", "vpn_servers.id")
        .select(
          "server_stats.*",
          "vpn_servers.name as server_name",
          "vpn_servers.ip_address",
          "vpn_servers.health_status"
        )
        .orderBy("vpn_servers.name");
    } catch (error) {
      console.error("Error finding all server stats:", error);
      throw error;
    }
  }

  // Get load balancing candidates (servers with lowest load)
  async getLoadBalancingCandidates(limit = 5) {
    try {
      // First try to get servers with stats
      let candidates = await db(this.tableName)
        .join("vpn_servers", "server_stats.server_id", "vpn_servers.id")
        .select(
          "server_stats.*",
          "vpn_servers.name as server_name",
          "vpn_servers.ip_address",
          "vpn_servers.port",
          "vpn_servers.api_key",
          "vpn_servers.max_clients",
          "vpn_servers.health_status"
        )
        .where("vpn_servers.is_active", true)
        .where("vpn_servers.health_status", "healthy")
        .where("server_stats.available_slots", ">", 0)
        .orderBy("server_stats.load_percentage", "asc")
        .orderBy("server_stats.available_slots", "desc")
        .limit(limit);

      // If no candidates with stats, fall back to active servers without stats
      if (candidates.length === 0) {
        console.log(
          "No servers with stats found, falling back to active servers..."
        );
        candidates = await db("vpn_servers")
          .select(
            "vpn_servers.id as server_id",
            "vpn_servers.name as server_name",
            "vpn_servers.ip_address",
            "vpn_servers.port",
            "vpn_servers.api_key",
            "vpn_servers.max_clients",
            "vpn_servers.health_status",
            db.raw("0 as active_configs"),
            db.raw("0 as total_configs"),
            db.raw("0 as total_traffic_used_gb"),
            db.raw("0 as average_traffic_per_config_gb"),
            db.raw("vpn_servers.max_clients as available_slots"),
            db.raw("0 as load_percentage")
          )
          .where("vpn_servers.is_active", true)
          // Allow servers with unknown health status for initial setup
          .where(function () {
            this.where("vpn_servers.health_status", "healthy")
              .orWhere("vpn_servers.health_status", "unknown")
              .orWhereNull("vpn_servers.health_status");
          })
          .limit(limit);
      }

      return candidates;
    } catch (error) {
      console.error("Error getting load balancing candidates:", error);
      throw error;
    }
  }

  // Get best server for new config (least loaded with available slots)
  async getBestServerForNewConfig() {
    try {
      const candidates = await this.getLoadBalancingCandidates(1);
      return candidates[0] || null;
    } catch (error) {
      console.error("Error getting best server for new config:", error);
      throw error;
    }
  }

  // Update stats from vpn-service response
  async updateFromVpnService(serverId, vpnServiceStats) {
    try {
      const activeConfigs = vpnServiceStats.configs?.active || 0;
      const totalConfigs = vpnServiceStats.configs?.total || 0;
      const totalTrafficUsed = vpnServiceStats.configs?.totalTrafficUsed || 0;

      // Calculate derived metrics
      const averageTrafficPerConfig =
        activeConfigs > 0 ? totalTrafficUsed / activeConfigs : 0;

      // Get server max_clients from vpn_servers table
      const server = await db("vpn_servers").where("id", serverId).first();
      const maxClients = server?.max_clients || 250;
      const availableSlots = Math.max(0, maxClients - activeConfigs);
      const loadPercentage =
        maxClients > 0 ? (activeConfigs / maxClients) * 100 : 0;

      const statsData = {
        active_configs: activeConfigs,
        total_configs: totalConfigs,
        total_traffic_used_gb: totalTrafficUsed,
        average_traffic_per_config_gb: averageTrafficPerConfig,
        available_slots: availableSlots,
        load_percentage: loadPercentage,
        detailed_stats: vpnServiceStats,
      };

      return await this.upsert(serverId, statsData);
    } catch (error) {
      console.error("Error updating stats from VPN service:", error);
      throw error;
    }
  }

  // Get overall system stats
  async getSystemStats() {
    try {
      const result = await db(this.tableName)
        .join("vpn_servers", "server_stats.server_id", "vpn_servers.id")
        .select(
          db.raw("COUNT(DISTINCT server_stats.server_id) as total_servers"),
          db.raw("SUM(server_stats.active_configs) as total_active_configs"),
          db.raw("SUM(server_stats.total_configs) as total_configs"),
          db.raw(
            "SUM(server_stats.total_traffic_used_gb) as total_traffic_used"
          ),
          db.raw("SUM(server_stats.available_slots) as total_available_slots"),
          db.raw("AVG(server_stats.load_percentage) as average_load_percentage")
        )
        .where("vpn_servers.is_active", true)
        .where("vpn_servers.health_status", "healthy")
        .first();

      return {
        total_servers: parseInt(result.total_servers) || 0,
        total_active_configs: parseInt(result.total_active_configs) || 0,
        total_configs: parseInt(result.total_configs) || 0,
        total_traffic_used: parseFloat(result.total_traffic_used) || 0,
        total_available_slots: parseInt(result.total_available_slots) || 0,
        average_load_percentage:
          parseFloat(result.average_load_percentage) || 0,
      };
    } catch (error) {
      console.error("Error getting system stats:", error);
      throw error;
    }
  }

  // Delete stats by server ID
  async deleteByServerId(serverId) {
    try {
      return await db(this.tableName).where("server_id", serverId).del();
    } catch (error) {
      console.error("Error deleting server stats by server ID:", error);
      throw error;
    }
  }
}

module.exports = new ServerStats();
