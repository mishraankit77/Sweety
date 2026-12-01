const express = require('express');
const { isValidDateString, validateReading, SLOT_LABELS } = require('../validation');
const { authMiddleware } = require('../middleware/auth');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidUuid(id) {
  return typeof id === 'string' && UUID_RE.test(id);
}

function serialize(row) {
  return {
    id: row.id,
    date: row.reading_date instanceof Date ? row.reading_date.toISOString().slice(0, 10) : row.reading_date,
    slot: row.slot,
    slotLabel: SLOT_LABELS[row.slot] || row.slot,
    value: row.value_mg_dl,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function readingsRoutes(pool) {
  const router = express.Router();
  router.use(authMiddleware);

  // GET /api/readings?date=YYYY-MM-DD — readings for one day (default: today).
  router.get('/', async (req, res) => {
    const date = req.query.date || new Date().toISOString().slice(0, 10);
    if (!isValidDateString(date)) {
      return res.status(400).json({ error: 'date must be in YYYY-MM-DD format.' });
    }
    try {
      const { rows } = await pool.query(
        'SELECT * FROM readings WHERE user_id = $1 AND reading_date = $2 ORDER BY slot',
        [req.user.id, date],
      );
      return res.json({ date, readings: rows.map(serialize) });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: 'Could not load readings.' });
    }
  });

  router.post('/', async (req, res) => {
    const { date, slot, value } = req.body || {};
    // Validate field formats before querying so invalid dates never cause a 500 Postgres DATE cast error.
    const fieldErrors = validateReading({ date, slot, value });
    if (fieldErrors.length > 0) return res.status(400).json({ errors: fieldErrors });

    try {
      const { rows: existing } = await pool.query(
        'SELECT slot FROM readings WHERE user_id = $1 AND reading_date = $2',
        [req.user.id, date],
      );
      const errors = validateReading({ date, slot, value }, existing);
      if (errors.length > 0) return res.status(400).json({ errors });

      const { rows } = await pool.query(
        'INSERT INTO readings (user_id, reading_date, slot, value_mg_dl) VALUES ($1, $2, $3, $4) RETURNING *',
        [req.user.id, date, slot, Number(value)],
      );
      return res.status(201).json({ reading: serialize(rows[0]) });
    } catch (err) {
      // 23505 = UNIQUE(user_id, reading_date, slot) — backstop if two
      // requests race past the application-level duplicate check.
      if (err.code === '23505') {
        return res.status(400).json({ errors: [{ field: 'slot', message: 'You already have a reading for this slot on this date.' }] });
      }
      console.error(err);
      return res.status(500).json({ error: 'Could not save reading.' });
    }
  });

  router.put('/:id', async (req, res) => {
    if (!isValidUuid(req.params.id)) {
      return res.status(404).json({ error: 'Reading not found.' });
    }
    const { date, slot, value } = req.body || {};
    try {
      const { rows: owned } = await pool.query(
        'SELECT * FROM readings WHERE id = $1 AND user_id = $2',
        [req.params.id, req.user.id],
      );
      if (owned.length === 0) return res.status(404).json({ error: 'Reading not found.' });

      const fieldErrors = validateReading({ date, slot, value });
      if (fieldErrors.length > 0) return res.status(400).json({ errors: fieldErrors });

      // Exclude this reading itself from the duplicate-slot / max-per-day check.
      const { rows: existing } = await pool.query(
        'SELECT slot FROM readings WHERE user_id = $1 AND reading_date = $2 AND id <> $3',
        [req.user.id, date, req.params.id],
      );
      const errors = validateReading({ date, slot, value }, existing);
      if (errors.length > 0) return res.status(400).json({ errors });

      const { rows } = await pool.query(
        'UPDATE readings SET reading_date = $1, slot = $2, value_mg_dl = $3, updated_at = NOW() WHERE id = $4 AND user_id = $5 RETURNING *',
        [date, slot, Number(value), req.params.id, req.user.id],
      );
      if (rows.length === 0) return res.status(404).json({ error: 'Reading not found.' });
      return res.json({ reading: serialize(rows[0]) });
    } catch (err) {
      if (err.code === '23505') {
        return res.status(400).json({ errors: [{ field: 'slot', message: 'You already have a reading for this slot on this date.' }] });
      }
      if (err.code === '22P02') {
        return res.status(400).json({ error: 'Invalid reading id.' });
      }
      console.error(err);
      return res.status(500).json({ error: 'Could not update reading.' });
    }
  });

  router.delete('/:id', async (req, res) => {
    if (!isValidUuid(req.params.id)) {
      return res.status(404).json({ error: 'Reading not found.' });
    }
    try {
      const { rowCount } = await pool.query(
        'DELETE FROM readings WHERE id = $1 AND user_id = $2',
        [req.params.id, req.user.id],
      );
      if (rowCount === 0) return res.status(404).json({ error: 'Reading not found.' });
      return res.status(204).send();
    } catch (err) {
      if (err.code === '22P02') {
        return res.status(400).json({ error: 'Invalid reading id.' });
      }
      console.error(err);
      return res.status(500).json({ error: 'Could not delete reading.' });
    }
  });

  return router;
}

module.exports = { readingsRoutes, serialize };
