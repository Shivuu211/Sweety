const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const createReportsRouter = require("../src/routes/reports");

const readings = [
  { id: 1, user_id: 7, date: "2026-12-01", slot: "Morning (fasting)", value: 100 },
  { id: 2, user_id: 7, date: "2026-12-02", slot: "Morning (fasting)", value: 110 },
  { id: 3, user_id: 7, date: "2026-12-03", slot: "Morning (fasting)", value: 111 },
  { id: 4, user_id: 7, date: "2026-12-04", slot: "Morning (fasting)", value: 110 },
  { id: 5, user_id: 7, date: "2026-12-07", slot: "Morning (fasting)", value: 110 },
  { id: 6, user_id: 7, date: "2026-11-30", slot: "Morning (fasting)", value: 90 },
];

function createMemoryDatabase() {
  const queries = [];
  return {
    queries,
    async query(sql, params) {
      queries.push({ sql: sql.replace(/\s+/g, " ").trim(), params });
      if (sql.includes("MAX(value)")) {
        const [userId, start, end] = params;
        const matching = readings.filter(
          (reading) =>
            reading.user_id === userId && reading.date >= start && reading.date <= end,
        );
        const values = matching.map((reading) => reading.value);
        const sum = values.reduce((total, value) => total + value, 0);
        return {
          rows: [{
            highest: values.length ? Math.max(...values) : null,
            lowest: values.length ? Math.min(...values) : null,
            average: values.length ? Math.round((sum / values.length) * 10) / 10 : null,
            count: values.length,
          }],
        };
      }

      const [userId, date] = params;
      return {
        rows: readings.filter(
          (reading) => reading.user_id === userId && reading.date === date,
        ).map(({ id, date: readingDate, slot, value }) => ({
          id,
          date: readingDate,
          slot,
          value,
        })),
      };
    },
  };
}

async function getReport(database, selectedDate, currentDate) {
  const app = express();
  app.use((req, _res, next) => {
    req.userId = 7;
    next();
  });
  app.use("/reports", createReportsRouter(database, () => currentDate));
  const server = app.listen(0);
  try {
    return await fetch(
      `http://127.0.0.1:${server.address().port}/reports?date=${selectedDate}`,
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("report API uses today's date for month-to-date SQL and selected date for daily SQL", async () => {
  const database = createMemoryDatabase();
  const response = await getReport(database, "2026-12-04", "2026-12-07");
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body.reports.daily, {
    start: "2026-12-04",
    end: "2026-12-04",
    highest: 110,
    lowest: 110,
    average: 110,
    count: 1,
  });
  assert.deepEqual(body.reports.monthToDate, {
    start: "2026-12-01",
    end: "2026-12-07",
    highest: 111,
    lowest: 100,
    average: 108.2,
    count: 5,
  });
  assert.deepEqual(body.reports.monthly, {
    start: "2026-11-01",
    end: "2026-11-30",
    highest: 90,
    lowest: 90,
    average: 90,
    count: 1,
  });
  assert.deepEqual(
    database.queries.slice(0, 3).map(({ params }) => params),
    [
      [7, "2026-12-04", "2026-12-04"],
      [7, "2026-12-01", "2026-12-07"],
      [7, "2026-11-01", "2026-11-30"],
    ],
  );
  assert.match(database.queries[0].sql, /date BETWEEN \$2 AND \$3/);
});
