exports.up = function (knex) {
  return knex.schema.createTable("server_stats", (table) => {
    table.uuid("id").primary().defaultTo(knex.raw("gen_random_uuid()"));
    table
      .uuid("server_id")
      .notNullable()
      .references("id")
      .inTable("vpn_servers")
      .onDelete("CASCADE");
    table.integer("active_configs").defaultTo(0);
    table.integer("total_configs").defaultTo(0);
    table.decimal("total_traffic_used_gb", 10, 2).defaultTo(0);
    table.decimal("average_traffic_per_config_gb", 10, 2).defaultTo(0);
    table.integer("available_slots").defaultTo(250);
    table.decimal("load_percentage", 5, 2).defaultTo(0); // Percentage of max_clients used
    table.jsonb("detailed_stats").defaultTo("{}"); // Store detailed stats from vpn-service
    table.timestamp("stats_updated_at").defaultTo(knex.fn.now());
    table.timestamps(true, true);

    // Indexes
    table.index(["server_id"]);
    table.index(["load_percentage"]);
    table.index(["available_slots"]);
    table.index(["stats_updated_at"]);
  });
};

exports.down = function (knex) {
  return knex.schema.dropTable("server_stats");
};
