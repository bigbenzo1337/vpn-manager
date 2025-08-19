exports.up = function (knex) {
  return knex.schema.createTable("vpn_servers", (table) => {
    table.uuid("id").primary().defaultTo(knex.raw("gen_random_uuid()"));
    table.string("name").notNullable();
    table.string("ip_address").notNullable().unique();
    table.integer("port").defaultTo(3000);
    table.string("api_key").notNullable();
    table.string("username").nullable();
    table.string("password").nullable();
    table.boolean("is_active").defaultTo(true);
    table.integer("max_clients").defaultTo(250); // Based on IP range 10.8.1.2-254
    table.jsonb("health_check_config").defaultTo("{}");
    table.timestamp("last_health_check").nullable();
    table.string("health_status").defaultTo("unknown"); // unknown, healthy, unhealthy
    table.text("notes").nullable();
    table.timestamps(true, true);

    // Indexes
    table.index(["is_active", "health_status"]);
    table.index(["ip_address"]);
  });
};

exports.down = function (knex) {
  return knex.schema.dropTable("vpn_servers");
};
