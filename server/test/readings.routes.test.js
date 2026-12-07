const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const createReadingsRouter = require("../src/routes/readings");

const today = new Date().toISOString().slice(0, 10);
const dateOffset = (offset) => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
};

function createMemoryPool(initialReadings) {
  const readings = initialReadings.map((reading) => ({ ...reading }));
  return {
    readings,
    async query(sql, params) {
      return executeQuery(sql, params);
    },
    async connect() {
      return {
        query: async (sql, params) => executeQuery(sql, params),
        release() {},
      };
    },
  };

  function executeQuery(sql, params) {
    const statement = sql.replace(/\s+/g, " ").trim().toUpperCase();
    if (["BEGIN", "COMMIT", "ROLLBACK"].includes(statement)) {
      return { rows: [], rowCount: null };
    }
    if (statement.startsWith("SELECT ID FROM USERS WHERE ID = $1 FOR UPDATE")) {
      return { rows: [{ id: params[0] }], rowCount: 1 };
    }
    if (statement.startsWith("SELECT ID, DATE, SLOT, VALUE FROM READINGS")) {
      const matches = readings
        .filter((row) => row.user_id === Number(params[0]))
        .filter((row) => !statement.includes("AND DATE = $2") || row.date === params[1])
        .sort((left, right) => right.date.localeCompare(left.date));
      return { rows: matches.map(({ id, date, slot, value }) => ({ id, date, slot, value })), rowCount: matches.length };
    }
    if (statement.startsWith("SELECT ID FROM READINGS WHERE ID = $1 AND USER_ID = $2")) {
      const reading = readings.find(
        (row) => row.id === Number(params[0]) && row.user_id === Number(params[1]),
      );
      return { rows: reading ? [{ id: reading.id }] : [], rowCount: reading ? 1 : 0 };
    }
    if (statement.startsWith("SELECT ID FROM READINGS") && statement.includes("AND SLOT = $3")) {
      const excludedId = statement.includes("AND ID <> $4") ? Number(params[3]) : null;
      const matches = readings.filter(
        (row) =>
          row.user_id === Number(params[0]) &&
          row.date === params[1] &&
          row.slot === params[2] &&
          (excludedId === null || row.id !== excludedId),
      );
      return { rows: matches.map(({ id }) => ({ id })), rowCount: matches.length };
    }
    if (statement.startsWith("SELECT COUNT(*)::INT AS COUNT FROM READINGS")) {
      const excludedId = statement.includes("AND ID <> $3") ? Number(params[2]) : null;
      const matches = readings.filter(
        (row) =>
          row.user_id === Number(params[0]) &&
          row.date === params[1] &&
          (excludedId === null || row.id !== excludedId),
      );
      return { rows: [{ count: matches.length }], rowCount: 1 };
    }
    if (statement.startsWith("INSERT INTO READINGS")) {
      const [userId, date, slot, value] = params;
      const reading = {
        id: Math.max(0, ...readings.map((row) => row.id)) + 1,
        user_id: Number(userId),
        date,
        slot,
        value: Number(value),
      };
      readings.push(reading);
      return {
        rows: [{ id: reading.id, date, slot, value: reading.value }],
        rowCount: 1,
      };
    }
    if (statement.startsWith("UPDATE READINGS")) {
      const [date, slot, value, id, userId] = params;
      const reading = readings.find(
        (row) => row.id === Number(id) && row.user_id === Number(userId),
      );
      if (!reading) return { rows: [], rowCount: 0 };
      Object.assign(reading, { date, slot, value: Number(value) });
      return { rows: [{ id: reading.id, date, slot, value: Number(value) }], rowCount: 1 };
    }
    throw new Error(`Unexpected SQL in route test: ${sql}`);
  }
}

async function sendCreate(pool, userId, body) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.userId = userId;
    next();
  });
  app.use("/readings", createReadingsRouter(pool));
  const server = app.listen(0);
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/readings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

async function sendList(pool, userId) {
  const app = express();
  app.use((req, _res, next) => {
    req.userId = userId;
    next();
  });
  app.use("/readings", createReadingsRouter(pool));
  const server = app.listen(0);
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/readings`);
    return { status: response.status, body: await response.json() };
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

async function sendUpdate(pool, userId, readingId, body) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.userId = userId;
    next();
  });
  app.use("/readings", createReadingsRouter(pool));
  const server = app.listen(0);
  try {
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}/readings/${readingId}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
    );
    return { status: response.status, body: response.status === 204 ? null : await response.json() };
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("adding a new reading still works", async () => {
  const pool = createMemoryPool([]);
  const response = await sendCreate(pool, 7, {
    date: today,
    slot: "Morning (fasting)",
    value: 105,
  });

  assert.equal(response.status, 201);
  assert.equal(response.body.reading.value, 105);
  assert.equal(pool.readings.length, 1);
});

test("the same slot can be created on different dates without replacing either reading", async () => {
  const pool = createMemoryPool([]);
  const firstDate = dateOffset(-6);
  const secondDate = dateOffset(-3);
  const first = await sendCreate(pool, 7, {
    date: firstDate,
    slot: "Morning (fasting)",
    value: 100,
  });
  const second = await sendCreate(pool, 7, {
    date: secondDate,
    slot: "Morning (fasting)",
    value: 110,
  });
  const listed = await sendList(pool, 7);

  assert.equal(first.status, 201);
  assert.equal(second.status, 201);
  assert.notEqual(first.body.reading.id, second.body.reading.id);
  assert.equal(listed.status, 200);
  assert.deepEqual(
    listed.body.readings.map(({ date, value }) => ({ date, value })),
    [{ date: secondDate, value: 110 }, { date: firstDate, value: 100 }],
  );
  assert.equal(pool.readings.length, 2);
});

test("creating the same slot twice on one date is rejected", async () => {
  const pool = createMemoryPool([]);
  const body = { date: today, slot: "Morning (fasting)", value: 100 };
  const first = await sendCreate(pool, 7, body);
  const duplicate = await sendCreate(pool, 7, { ...body, value: 110 });

  assert.equal(first.status, 201);
  assert.equal(duplicate.status, 409);
  assert.equal(pool.readings.length, 1);
  assert.equal(pool.readings[0].value, 100);
});

test("updating a reading excludes that reading from its duplicate check", async () => {
  const otherDate = dateOffset(-2);
  const pool = createMemoryPool([
    { id: 1, user_id: 7, date: today, slot: "Morning (fasting)", value: 100 },
    { id: 2, user_id: 7, date: otherDate, slot: "Morning (fasting)", value: 110 },
  ]);
  const response = await sendUpdate(pool, 7, 1, {
    date: today,
    slot: "Morning (fasting)",
    value: 118,
  });

  assert.equal(response.status, 200);
  assert.equal(response.body.reading.value, 118);
  assert.equal(pool.readings.length, 2);
  assert.equal(pool.readings[0].value, 118);
  assert.equal(pool.readings[1].id, 2);
  assert.equal(pool.readings[1].date, otherDate);
  assert.equal(pool.readings[1].value, 110);
});

test("updating to another reading's date and slot is rejected", async () => {
  const pool = createMemoryPool([
    { id: 1, user_id: 7, date: today, slot: "Morning (fasting)", value: 100 },
    { id: 2, user_id: 7, date: today, slot: "After breakfast", value: 140 },
  ]);
  const response = await sendUpdate(pool, 7, 1, {
    date: today,
    slot: "After breakfast",
    value: 118,
  });

  assert.equal(response.status, 409);
  assert.equal(response.body.error, "You already have an After breakfast reading for this date.");
  assert.equal(pool.readings[0].slot, "Morning (fasting)");
});

test("updating another user's reading is not allowed", async () => {
  const pool = createMemoryPool([
    { id: 1, user_id: 7, date: today, slot: "Morning (fasting)", value: 100 },
  ]);
  const response = await sendUpdate(pool, 8, 1, {
    date: today,
    slot: "Morning (fasting)",
    value: 118,
  });

  assert.equal(response.status, 404);
  assert.equal(pool.readings[0].value, 100);
});

test("moving into a day with four occupied slots is rejected", async () => {
  const targetDate = dateOffset(-3);
  const originalDate = dateOffset(-4);
  const pool = createMemoryPool([
    { id: 1, user_id: 7, date: originalDate, slot: "Morning (fasting)", value: 100 },
    { id: 2, user_id: 7, date: targetDate, slot: "Morning (fasting)", value: 101 },
    { id: 3, user_id: 7, date: targetDate, slot: "After breakfast", value: 102 },
    { id: 4, user_id: 7, date: targetDate, slot: "After lunch", value: 103 },
    { id: 5, user_id: 7, date: targetDate, slot: "After dinner", value: 104 },
  ]);
  const response = await sendUpdate(pool, 7, 1, {
    date: targetDate,
    slot: "Morning (fasting)",
    value: 118,
  });

  assert.equal(response.status, 409);
  assert.equal(response.body.error, "You already have an Morning (fasting) reading for this date.");
  assert.equal(pool.readings[0].date, originalDate);
});
