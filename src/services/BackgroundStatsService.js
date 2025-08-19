const VpnServer = require("../models/VpnServer");
const VpnServerService = require("./VpnServerService");
const ServerStats = require("../models/ServerStats");

class BackgroundStatsService {
  constructor() {
    if (BackgroundStatsService.instance) {
      return BackgroundStatsService.instance;
    }
    this.isRunning = false;
    this.updateInterval = null;
    this.vpnService = VpnServerService; // Already a singleton instance
    BackgroundStatsService.instance = this;
  }

  // Start background stats updates
  start(intervalMinutes = 5) {
    if (this.isRunning) {
      console.log("Background stats service is already running");
      return;
    }

    console.log(
      `🔄 Starting background stats service (interval: ${intervalMinutes} minutes)`
    );
    this.isRunning = true;

    // Run initial updates
    this.updateAllStats();
    this.syncAllConfigs();

    // Set up periodic updates
    this.updateInterval = setInterval(() => {
      this.updateAllStats();
      this.syncAllConfigs();
    }, intervalMinutes * 60 * 1000);
  }

  // Stop background stats updates
  stop() {
    if (!this.isRunning) {
      console.log("Background stats service is not running");
      return;
    }

    console.log("🛑 Stopping background stats service");
    this.isRunning = false;

    if (this.updateInterval) {
      clearInterval(this.updateInterval);
      this.updateInterval = null;
    }
  }

  // Update stats for all servers (non-blocking)
  async updateAllStats() {
    try {
      const servers = await VpnServer.findActive();

      if (servers.length === 0) {
        console.log("📊 No active servers to update stats for");
        return;
      }

      console.log(`📊 Updating stats for ${servers.length} server(s)...`);

      // Update stats for each server in parallel (non-blocking)
      const updatePromises = servers.map((server) =>
        this.updateServerStats(server)
      );

      // Don't await - let them run in background
      Promise.allSettled(updatePromises).then((results) => {
        const successful = results.filter(
          (r) => r.status === "fulfilled"
        ).length;
        const failed = results.filter((r) => r.status === "rejected").length;

        console.log(
          `📊 Stats update completed: ${successful} successful, ${failed} failed`
        );
      });
    } catch (error) {
      console.error("❌ Error in background stats update:", error.message);
    }
  }

  // Update stats for a single server
  async updateServerStats(server) {
    try {
      // Health check
      const healthResult = await this.vpnService.healthCheck(server);

      if (healthResult.healthy) {
        // Get stats from VPN server
        const stats = await this.vpnService.getServerStats(server);
        console.log(
          `✅ Updated stats for ${server.name}: ${
            stats.configs?.active || 0
          } active configs`
        );
      } else {
        console.log(
          `⚠️  Server ${server.name} is unhealthy: ${healthResult.error}`
        );
      }
    } catch (error) {
      console.error(
        `❌ Failed to update stats for ${server.name}:`,
        error.message
      );
    }
  }

  // Sync all configs (non-blocking)
  async syncAllConfigs() {
    try {
      console.log("🔄 Starting config sync...");

      // Don't await - let it run in background
      this.vpnService
        .syncConfigAssignments()
        .then((results) => {
          const successful = results.filter(
            (r) => r.status === "success"
          ).length;
          const failed = results.filter((r) => r.status === "error").length;

          let totalMissingInDb = 0;
          let totalMissingOnServer = 0;
          results.forEach((r) => {
            if (r.status === "success") {
              totalMissingInDb += r.missingInOurDb;
              totalMissingOnServer += r.missingOnServer;
            }
          });

          console.log(
            `📊 Config sync completed: ${successful} servers successful, ${failed} failed`
          );
          if (totalMissingInDb > 0 || totalMissingOnServer > 0) {
            console.log(
              `📊 Synced ${totalMissingInDb} missing configs in DB, marked ${totalMissingOnServer} configs as revoked`
            );
          }
        })
        .catch((error) => {
          console.error("❌ Error in config sync:", error.message);
        });
    } catch (error) {
      console.error("❌ Error starting config sync:", error.message);
    }
  }

  // Force immediate updates (for API endpoints)
  async forceUpdate() {
    console.log("🔄 Forcing immediate updates...");
    await Promise.all([this.updateAllStats(), this.syncAllConfigs()]);
  }

  // Get service status
  getStatus() {
    return {
      isRunning: this.isRunning,
      intervalMinutes: this.updateInterval ? 5 : null,
      lastUpdate: new Date().toISOString(),
    };
  }
}

// Create and export singleton instance
const instance = new BackgroundStatsService();
module.exports = instance;
