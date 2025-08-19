exports.up = function (knex) {
  return knex.schema.createTable("api_keys", (table) => {
    table.uuid("id").primary().defaultTo(knex.raw("gen_random_uuid()"));
    table.string("name").notNullable();
    table.string("key_hash").notNullable().unique(); // Store hashed API key
    table.jsonb("permissions").defaultTo("[]");
    table.boolean("is_active").defaultTo(true);
    table.timestamp("expires_at").nullable();
    table.timestamp("last_used").nullable();
    table.text("description").nullable();
    table.timestamps(true, true);

    // Indexes
    table.index(["key_hash"]);
    table.index(["is_active"]);
    table.index(["expires_at"]);
  });
};

exports.down = function (knex) {
  return knex.schema.dropTable("api_keys");
};
