const jwt = require('jsonwebtoken');

function resolveJwtSecret() {
  const env = process.env.NODE_ENV;
  const secret = typeof process.env.JWT_SECRET === 'string' ? process.env.JWT_SECRET.trim() : '';

  if (env === 'production') {
    if (secret.length < 32) {
      throw new Error('JWT_SECRET environment variable must be at least 32 characters in production.');
    }
    return secret;
  }

  if (secret) {
    return secret;
  }

  if (env === 'development' || env === 'test') {
    return 'dev-only-secret-change-me';
  }

  throw new Error('JWT_SECRET environment variable is required outside development/test.');
}

const JWT_SECRET = resolveJwtSecret();
const JWT_EXPIRES_IN = '7d';

function signToken(user) {
  return jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: JWT_EXPIRES_IN,
  });
}

function authMiddleware(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing auth token' });
  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    if (!payload || typeof payload.id !== 'string') {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
    req.user = payload;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

module.exports = { signToken, authMiddleware };
