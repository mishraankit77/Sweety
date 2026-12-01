require('dotenv').config();
const bcrypt = require('bcrypt');
const { pool } = require('./db');

// Seed script: creates a demo user with sample readings across several days
// so reports can be checked by hand. Safe to re-run (ON CONFLICT DO NOTHING).
// Demo login: demo@sweety.app / demo12345

const DEMO_EMAIL = 'demo@sweety.app';
const DEMO_PASSWORD = 'demo12345';

const SAMPLE = [
  // date, slot, value
  ['2026-11-25', 'morning_fasting', 98],
  ['2026-11-25', 'after_breakfast', 142],
  ['2026-11-25', 'after_lunch', 128],
  ['2026-11-25', 'after_dinner', 115],
  ['2026-11-26', 'morning_fasting', 102],
  ['2026-11-26', 'after_breakfast', 155],
  ['2026-11-26', 'after_lunch', 131],
  ['2026-11-27', 'morning_fasting', 95],
  ['2026-11-27', 'after_dinner', 121],
  ['2026-11-28', 'morning_fasting', 100],
  ['2026-11-28', 'after_breakfast', 148],
];

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const { rows } = await pool.query(
    `INSERT INTO users (email, password_hash) VALUES ($1, $2)
     ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash
     RETURNING id`,
    [DEMO_EMAIL, passwordHash],
  );
  const userId = rows[0].id;

  for (const [date, slot, value] of SAMPLE) {
    await pool.query(
      `INSERT INTO readings (user_id, reading_date, slot, value_mg_dl) VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, reading_date, slot) DO NOTHING`,
      [userId, date, slot, value],
    );
  }
  console.log(`Seeded demo user ${DEMO_EMAIL} / ${DEMO_PASSWORD} with ${SAMPLE.length} readings.`);
  console.log('Hand-check: 2026-11-25 daily report should be count 4, highest 142, lowest 98, average 120.8.');
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
