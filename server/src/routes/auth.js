const express = require('express');
const bcrypt = require('bcrypt');
const rateLimit = require('express-rate-limit');
const { signToken } = require('../middleware/auth');

const SALT_ROUNDS = 10;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_PASSWORD_BYTES = 72;

function authRoutes(pool) {
  const router = express.Router();
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === 'test',
    message: { error: 'Too many authentication attempts, please try again later.' },
  });
  router.use(authLimiter);

  router.post('/register', async (req, res) => {
    const { email, password } = req.body || {};
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!normalizedEmail || !EMAIL_RE.test(normalizedEmail)) {
      return res.status(400).json({ error: 'A valid email is required.' });
    }
    if (typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    if (!password.trim()) {
      return res.status(400).json({ error: 'Password cannot be whitespace only.' });
    }
    if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
      return res.status(400).json({ error: 'Password must be at most 72 bytes.' });
    }
    try {
      const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
      const { rows } = await pool.query(
        'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email, created_at',
        [normalizedEmail, passwordHash],
      );
      const user = rows[0];
      return res.status(201).json({ user, token: signToken(user) });
    } catch (err) {
      if (err.code === '23505') {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }
      console.error(err);
      return res.status(500).json({ error: 'Could not create account.' });
    }
  });

  router.post('/login', async (req, res) => {
    const { email, password } = req.body || {};
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!normalizedEmail || typeof password !== 'string' || !password.trim()) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
      return res.status(400).json({ error: 'Password must be at most 72 bytes.' });
    }
    try {
      const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [normalizedEmail]);
      const user = rows[0];
      if (!user || !(await bcrypt.compare(password, user.password_hash))) {
        return res.status(401).json({ error: 'Wrong email or password.' });
      }
      return res.json({
        user: { id: user.id, email: user.email, created_at: user.created_at },
        token: signToken(user),
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: 'Could not log in.' });
    }
  });

  return router;
}

module.exports = { authRoutes };
