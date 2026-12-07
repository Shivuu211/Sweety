const bcrypt = require("bcryptjs");
const pool = require("./db");

async function seed() {
  const email = (process.env.DEMO_EMAIL || "demo@sweety.local").toLowerCase();
  const password = process.env.DEMO_PASSWORD || "demo-password-123";
  const passwordHash = await bcrypt.hash(password, 12);

  const userResult = await pool.query(
    `INSERT INTO users (name, email, password_hash)
     VALUES ('Demo User', $1, $2)
     ON CONFLICT (email) DO UPDATE
     SET name = EXCLUDED.name, password_hash = EXCLUDED.password_hash
     RETURNING id`,
    [email, passwordHash],
  );
  const userId = userResult.rows[0].id;
  const today = new Date();
  const dates = [-1, -2, -4].map((offset) => {
    const date = new Date(today);
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
  });
  const samples = [
    [dates[0], "Morning (fasting)", 105],
    [dates[0], "After breakfast", 142],
    [dates[0], "After lunch", 128],
    [dates[0], "After dinner", 136],
    [dates[1], "Morning (fasting)", 99],
    [dates[1], "After lunch", 131],
    [dates[2], "Morning (fasting)", 110],
  ];
  for (const [date, slot, value] of samples) {
    await pool.query(
      `INSERT INTO readings (user_id, date, slot, value)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, date, slot) DO NOTHING`,
      [userId, date, slot, value],
    );
  }
  console.log(`Seeded demo account: ${email}`);
}

seed()
  .catch((error) => {
    console.error("Could not seed demo data:", error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
