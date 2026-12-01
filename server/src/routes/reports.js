const express = require('express');
const { summarize } = require('../reports');
const { isValidDateString } = require('../validation');
const { authMiddleware } = require('../middleware/auth');
const { serialize } = require('./readings');

function firstOfMonth(dateStr) {
  return `${dateStr.slice(0, 7)}-01`;
}

function previousMonthRange(dateStr) {
  // "Monthly" = the whole previous calendar month relative to `date`.
  const d = new Date(`${dateStr}T00:00:00Z`);
  const prev = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1));
  const start = prev.toISOString().slice(0, 10);
  const end = new Date(Date.UTC(prev.getUTCFullYear(), prev.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
  return { start, end };
}

function reportsRoutes(pool) {
  const router = express.Router();
  router.use(authMiddleware);

  function checkDate(req, res) {
    const date = req.query.date || new Date().toISOString().slice(0, 10);
    if (!isValidDateString(date)) {
      res.status(400).json({ error: 'date must be in YYYY-MM-DD format.' });
      return null;
    }
    return date;
  }

  async function load(userId, start, end) {
    const { rows } = await pool.query(
      'SELECT * FROM readings WHERE user_id = $1 AND reading_date BETWEEN $2 AND $3 ORDER BY reading_date, slot',
      [userId, start, end],
    );
    return rows;
  }

  // GET /api/reports/daily?date=YYYY-MM-DD — that one day, with the list.
  router.get('/daily', async (req, res) => {
    const date = checkDate(req, res);
    if (!date) return;
    try {
      const rows = await load(req.user.id, date, date);
      return res.json({ type: 'daily', date, from: date, to: date, ...summarize(rows.map((r) => r.value_mg_dl)), readings: rows.map(serialize) });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: 'Could not load report.' });
    }
  });

  // GET /api/reports/month-to-date?date=YYYY-MM-DD — 1st of the month to `date`.
  router.get('/month-to-date', async (req, res) => {
    const date = checkDate(req, res);
    if (!date) return;
    const start = firstOfMonth(date);
    try {
      const rows = await load(req.user.id, start, date);
      return res.json({ type: 'month-to-date', date, from: start, to: date, ...summarize(rows.map((r) => r.value_mg_dl)) });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: 'Could not load report.' });
    }
  });

  // GET /api/reports/monthly?date=YYYY-MM-DD — the whole previous calendar month.
  router.get('/monthly', async (req, res) => {
    const date = checkDate(req, res);
    if (!date) return;
    const { start, end } = previousMonthRange(date);
    try {
      const rows = await load(req.user.id, start, end);
      return res.json({ type: 'monthly', date, from: start, to: end, ...summarize(rows.map((r) => r.value_mg_dl)) });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: 'Could not load report.' });
    }
  });

  return router;
}

module.exports = { reportsRoutes, previousMonthRange };
