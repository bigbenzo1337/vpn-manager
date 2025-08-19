exports.up = function (knex) {
  return knex.schema.createTable("config_assignments", (table) => {
    table.uuid("id").primary().defaultTo(knex.raw("gen_random_uuid()"));
    table
      .uuid("server_id")
      .notNullable()
      .references("id")
      .inTable("vpn_servers")
      .onDelete("CASCADE");
    table.string("config_id").notNullable(); // The config_id from vpn-service
    table.string("user_id").notNullable();
    table.string("config_name").nullable();
    table.string("client_ip").nullable();
    table.decimal("traffic_limit_gb", 10, 2).nullable();
    table.decimal("traffic_used_gb", 10, 2).defaultTo(0);
    table.string("status").defaultTo("active"); // active, revoked, expired
    table.timestamp("expires_at").nullable();
    table.timestamp("created_at").defaultTo(knex.fn.now());
    table.timestamp("updated_at").defaultTo(knex.fn.now());

    // Indexes
    table.index(["server_id"]);
    table.index(["config_id"]);
    table.index(["user_id"]);
    table.index(["status"]);
    table.index(["created_at"]);

    // Unique constraint to prevent duplicate assignments
    table.unique(["server_id", "config_id"]);
  });
};

exports.down = function (knex) {
  return knex.schema.dropTable("config_assignments");
};
