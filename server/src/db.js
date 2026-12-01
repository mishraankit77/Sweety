require('dotenv').config();
const { Pool } = require('pg');

// Single shared pool. DATABASE_URL is the only connection setting, so the
// same code works locally (docker-compose) and in any hosted Postgres.
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

pool.on('error', (err) => console.error('Unexpected pg pool error', err));

module.exports = { pool };
