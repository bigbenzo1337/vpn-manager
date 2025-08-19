const db = require("../database/connection");

class ConfigAssignment {
  constructor() {
    this.tableName = "config_assignments";
  }

  // Create a new config assignment
  async create(assignmentData) {
    try {
      const [assignment] = await db(this.tableName)
        .insert(assignmentData)
        .returning("*");
      return assignment;
    } catch (error) {
      console.error("Error creating config assignment:", error);
      throw error;
    }
  }

  // Find assignment by config ID
  async findByConfigId(configId) {
    try {
      return await db(this.tableName)
        .join("vpn_servers", "config_assignments.server_id", "vpn_servers.id")
        .select(
          "config_assignments.*",
          "vpn_servers.name as server_name",
          "vpn_servers.ip_address",
          "vpn_servers.port"
        )
        .where("config_assignments.config_id", configId)
        .first();
    } catch (error) {
      console.error("Error finding config assignment by config ID:", error);
      throw error;
    }
  }

  // Find assignments by user ID
  async findByUserId(userId) {
    try {
      return await db(this.tableName)
        .join("vpn_servers", "config_assignments.server_id", "vpn_servers.id")
        .select(
          "config_assignments.*",
          "vpn_servers.name as server_name",
          "vpn_servers.ip_address",
          "vpn_servers.port"
        )
        .where("config_assignments.user_id", userId)
        .orderBy("config_assignments.created_at", "desc");
    } catch (error) {
      console.error("Error finding config assignments by user ID:", error);
      throw error;
    }
  }

  // Find active assignments by user ID
  async findActiveByUserId(userId) {
    try {
      return await db(this.tableName)
        .join("vpn_servers", "config_assignments.server_id", "vpn_servers.id")
        .select(
          "config_assignments.*",
          "vpn_servers.name as server_name",
          "vpn_servers.ip_address",
          "vpn_servers.port"
        )
        .where("config_assignments.user_id", userId)
        .where("config_assignments.status", "active")
        .orderBy("config_assignments.created_at", "desc");
    } catch (error) {
      console.error(
        "Error finding active config assignments by user ID:",
        error
      );
      throw error;
    }
  }

  // Find assignments by server ID
  async findByServerId(serverId, status = null) {
    try {
      let query = db(this.tableName).where("server_id", serverId);

      if (status) {
        query = query.where("status", status);
      }

      return await query.orderBy("created_at", "desc");
    } catch (error) {
      console.error("Error finding config assignments by server ID:", error);
      throw error;
    }
  }

  // Update assignment
  async update(id, updateData) {
    try {
      const [assignment] = await db(this.tableName)
        .where("id", id)
        .update({
          ...updateData,
          updated_at: db.fn.now(),
        })
        .returning("*");
      return assignment;
    } catch (error) {
      console.error("Error updating config assignment:", error);
      throw error;
    }
  }

  // Update assignment by config ID
  async updateByConfigId(configId, updateData) {
    try {
      const [assignment] = await db(this.tableName)
        .where("config_id", configId)
        .update({
          ...updateData,
          updated_at: db.fn.now(),
        })
        .returning("*");
      return assignment;
    } catch (error) {
      console.error("Error updating config assignment by config ID:", error);
      throw error;
    }
  }

  // Update traffic usage
  async updateTrafficUsage(configId, trafficUsedGb) {
    try {
      const [assignment] = await db(this.tableName)
        .where("config_id", configId)
        .update({
          traffic_used_gb: trafficUsedGb,
          updated_at: db.fn.now(),
        })
        .returning("*");
      return assignment;
    } catch (error) {
      console.error("Error updating traffic usage:", error);
      throw error;
    }
  }

  // Revoke assignment
  async revoke(configId, reason = "Manual revocation") {
    try {
      const [assignment] = await db(this.tableName)
        .where("config_id", configId)
        .update({
          status: "revoked",
          updated_at: db.fn.now(),
        })
        .returning("*");
      return assignment;
    } catch (error) {
      console.error("Error revoking config assignment:", error);
      throw error;
    }
  }

  // Get all assignments with pagination
  async findAllPaginated(page = 1, limit = 10, filters = {}) {
    try {
      const offset = (page - 1) * limit;

      // Base query for filters
      const baseQuery = db(this.tableName).join(
        "vpn_servers",
        "config_assignments.server_id",
        "vpn_servers.id"
      );

      // Apply filters
      if (filters.status) {
        baseQuery.where("config_assignments.status", filters.status);
      }
      if (filters.user_id) {
        baseQuery.where("config_assignments.user_id", filters.user_id);
      }
      if (filters.server_id) {
        baseQuery.where("config_assignments.server_id", filters.server_id);
      }

      // Get total count using the base query
      const totalCount = await baseQuery
        .clone()
        .count("config_assignments.id as count")
        .first();

      // Get paginated data with all fields
      const assignments = await baseQuery
        .clone()
        .select(
          "config_assignments.*",
          "vpn_servers.name as server_name",
          "vpn_servers.ip_address"
        )
        .orderBy("config_assignments.created_at", "desc")
        .limit(limit)
        .offset(offset);

      return {
        assignments,
        pagination: {
          page,
          limit,
          total: parseInt(totalCount.count),
          totalPages: Math.ceil(parseInt(totalCount.count) / limit),
        },
      };
    } catch (error) {
      console.error("Error finding all assignments with pagination:", error);
      throw error;
    }
  }

  // Count active assignments by server ID
  async countActiveByServerId(serverId) {
    try {
      const result = await db(this.tableName)
        .count("* as count")
        .where("server_id", serverId)
        .where("status", "active")
        .first();
      return parseInt(result.count);
    } catch (error) {
      console.error("Error counting active assignments by server ID:", error);
      throw error;
    }
  }

  // Get assignments that need traffic updates (older than specified time)
  async findNeedingTrafficUpdate(hoursOld = 1) {
    try {
      const cutoffTime = new Date(Date.now() - hoursOld * 60 * 60 * 1000);

      return await db(this.tableName)
        .where("status", "active")
        .where("updated_at", "<", cutoffTime)
        .orderBy("updated_at", "asc");
    } catch (error) {
      console.error("Error finding assignments needing traffic update:", error);
      throw error;
    }
  }

  // Delete assignment
  async delete(id) {
    try {
      return await db(this.tableName).where("id", id).del();
    } catch (error) {
      console.error("Error deleting config assignment:", error);
      throw error;
    }
  }
}

module.exports = new ConfigAssignment();
