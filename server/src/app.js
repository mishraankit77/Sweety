const express = require('express');
const cors = require('cors');
const { authRoutes } = require('./routes/auth');
const { readingsRoutes } = require('./routes/readings');
const { reportsRoutes } = require('./routes/reports');

// createApp(pool) so tests can inject an in-memory pg-mem pool instead of
// a real Postgres connection; src/index.js wires in the real pool.
function createApp(pool) {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });
  app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (req, res) => res.json({ ok: true, service: 'sweety' }));
  app.use('/api/auth', authRoutes(pool));
  app.use('/api/readings', readingsRoutes(pool));
  app.use('/api/reports', reportsRoutes(pool));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request payload is too large.' });
    }
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({ error: 'Invalid JSON payload.' });
    }
    console.error(err);
    return res.status(500).json({ error: 'Something went wrong.' });
  });

  return app;
}

module.exports = { createApp };
