const express = require("express");
const { isValidDate } = require("../validation");
const { getReportRanges } = require("../reporting");

function createReportsRouter(database, getCurrentDate = () => new Date().toISOString().slice(0, 10)) {
  if (!database) database = require("../db");
  const router = express.Router();

  router.get("/", async (req, res, next) => {
    const selectedDate = req.query.date;
    if (!isValidDate(selectedDate)) {
      return res.status(400).json({ error: "Please choose a valid report date." });
    }
    const ranges = getReportRanges(selectedDate, getCurrentDate());

    try {
      const reports = {};
      for (const [key, range] of Object.entries(ranges)) {
        const result = await database.query(
          `SELECT
           MAX(value)::int AS highest,
           MIN(value)::int AS lowest,
           ROUND(AVG(value)::numeric, 1)::float AS average,
           COUNT(*)::int AS count
         FROM readings
         WHERE user_id = $1 AND date BETWEEN $2 AND $3`,
          [req.userId, range.start, range.end],
        );
        reports[key] = { ...range, ...result.rows[0] };
      }

      const dailyReadings = await database.query(
        `SELECT id, date, slot, value
       FROM readings WHERE user_id = $1 AND date = $2
       ORDER BY CASE slot
         WHEN 'Morning (fasting)' THEN 1
         WHEN 'After breakfast' THEN 2
         WHEN 'After lunch' THEN 3
         ELSE 4 END`,
        [req.userId, selectedDate],
      );
      return res.json({ selectedDate, reports, readings: dailyReadings.rows });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

module.exports = createReportsRouter;
