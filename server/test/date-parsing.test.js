const test = require("node:test");
const assert = require("node:assert/strict");
const { types } = require("pg");
const configureDateParser = require("../src/date-parser");

test("PostgreSQL DATE values remain calendar-date strings", () => {
  const dateOid = types.builtins.DATE;
  const previousParser = types.getTypeParser(dateOid);

  configureDateParser(types);

  try {
    const parsedDate = types.getTypeParser(dateOid)("2026-12-07");
    assert.equal(parsedDate, "2026-12-07");
    assert.equal(typeof parsedDate, "string");
  } finally {
    types.setTypeParser(dateOid, previousParser);
  }
});
