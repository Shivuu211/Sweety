const { Pool, types } = require("pg");
const { databaseUrl } = require("./config");
const configureDateParser = require("./date-parser");

configureDateParser(types);

const pool = new Pool({ connectionString: databaseUrl });

module.exports = pool;
