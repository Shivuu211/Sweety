const express = require("express");
const { validateReading, isValidDate } = require("../validation");

function duplicateSlotError(slot) {
  return `You already have an ${slot} reading for this date.`;
}

function createReadingsRouter(database) {
  const router = express.Router();
  if (!database) database = require("../db");

  router.get("/", async (req, res, next) => {
    const { date } = req.query;
    if (date && !isValidDate(date)) {
      return res.status(400).json({ error: "Please enter a valid date." });
    }
    try {
      const result = date
        ? await database.query(
            "SELECT id, date, slot, value FROM readings WHERE user_id = $1 AND date = $2 ORDER BY slot",
            [req.userId, date],
          )
        : await database.query(
            "SELECT id, date, slot, value FROM readings WHERE user_id = $1 ORDER BY date DESC, slot",
            [req.userId],
          );
      return res.json({ readings: result.rows });
    } catch (error) {
      return next(error);
    }
  });

  router.post("/", async (req, res, next) => {
    const { date, slot, value } = req.body;
    const validationError = validateReading({ date, slot, value });
    if (validationError) return res.status(400).json({ error: validationError });

    let client;
    let transactionStarted = false;
    try {
      client = await database.connect();
      await client.query("BEGIN");
      transactionStarted = true;
      await client.query("SELECT id FROM users WHERE id = $1 FOR UPDATE", [req.userId]);
      const duplicateResult = await client.query(
        "SELECT id FROM readings WHERE user_id = $1 AND date = $2 AND slot = $3",
        [req.userId, date, slot],
      );
      if (duplicateResult.rowCount) {
        await client.query("ROLLBACK");
        transactionStarted = false;
        return res.status(409).json({ error: duplicateSlotError(slot) });
      }
      const countResult = await client.query(
        "SELECT COUNT(*)::int AS count FROM readings WHERE user_id = $1 AND date = $2",
        [req.userId, date],
      );
      if (countResult.rows[0].count >= 4) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "You can add only 4 readings per day." });
      }
      const result = await client.query(
        `INSERT INTO readings (user_id, date, slot, value)
         VALUES ($1, $2, $3, $4)
         RETURNING id, date, slot, value`,
        [req.userId, date, slot, Number(value)],
      );
      await client.query("COMMIT");
      return res.status(201).json({ reading: result.rows[0] });
    } catch (error) {
      if (client && transactionStarted) await client.query("ROLLBACK");
      if (error.code === "23505") {
        return res.status(409).json({ error: duplicateSlotError(slot) });
      }
      return next(error);
    } finally {
      if (client) client.release();
    }
  });

  router.put("/:id", async (req, res, next) => {
    const { date, slot, value } = req.body;
    const validationError = validateReading({ date, slot, value });
    if (validationError) return res.status(400).json({ error: validationError });

    let client;
    let transactionStarted = false;
    try {
      client = await database.connect();
      await client.query("BEGIN");
      transactionStarted = true;
      await client.query("SELECT id FROM users WHERE id = $1 FOR UPDATE", [req.userId]);
      const readingResult = await client.query(
        "SELECT id FROM readings WHERE id = $1 AND user_id = $2 FOR UPDATE",
        [req.params.id, req.userId],
      );
      if (!readingResult.rowCount) {
        await client.query("ROLLBACK");
        transactionStarted = false;
        return res.status(404).json({ error: "Reading not found." });
      }
      const readingId = readingResult.rows[0].id;
      const duplicateResult = await client.query(
        `SELECT id FROM readings
         WHERE user_id = $1 AND date = $2 AND slot = $3 AND id <> $4`,
        [req.userId, date, slot, readingId],
      );
      if (duplicateResult.rowCount) {
        await client.query("ROLLBACK");
        transactionStarted = false;
        return res.status(409).json({ error: duplicateSlotError(slot) });
      }
      const countResult = await client.query(
        `SELECT COUNT(*)::int AS count
         FROM readings WHERE user_id = $1 AND date = $2 AND id <> $3`,
        [req.userId, date, readingId],
      );
      if (countResult.rows[0].count >= 4) {
        await client.query("ROLLBACK");
        transactionStarted = false;
        return res.status(400).json({ error: "You can add only 4 readings per day." });
      }
      const result = await client.query(
        `UPDATE readings
         SET date = $1, slot = $2, value = $3
         WHERE id = $4 AND user_id = $5
         RETURNING id, date, slot, value`,
        [date, slot, Number(value), readingId, req.userId],
      );
      if (!result.rowCount) {
        await client.query("ROLLBACK");
        transactionStarted = false;
        return res.status(404).json({ error: "Reading not found." });
      }
      await client.query("COMMIT");
      transactionStarted = false;
      return res.json({ reading: result.rows[0] });
    } catch (error) {
      if (client && transactionStarted) await client.query("ROLLBACK");
      if (error.code === "23505") {
        return res.status(409).json({ error: duplicateSlotError(slot) });
      }
      return next(error);
    } finally {
      if (client) client.release();
    }
  });

  router.delete("/:id", async (req, res, next) => {
    try {
      const result = await database.query(
        "DELETE FROM readings WHERE id = $1 AND user_id = $2",
        [req.params.id, req.userId],
      );
      if (!result.rowCount) return res.status(404).json({ error: "Reading not found." });
      return res.status(204).end();
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

module.exports = createReadingsRouter;
