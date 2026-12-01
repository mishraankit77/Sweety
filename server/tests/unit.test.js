process.env.NODE_ENV = process.env.NODE_ENV || 'test';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

const {
  SLOTS,
  SLOT_LABELS,
  MIN_VALUE,
  MAX_VALUE,
  MAX_PER_DAY,
  isValidDateString,
  isFutureDate,
  validateReading,
} = require('../src/validation');
const { summarize } = require('../src/reports');
const { previousMonthRange } = require('../src/routes/reports');
const { signToken, authMiddleware, JWT_SECRET } = require('../src/middleware/auth');
const { serialize } = require('../src/routes/readings');

describe('validation.js', () => {
  describe('isValidDateString', () => {
    it('accepts normal valid YYYY-MM-DD dates', () => {
      assert.equal(isValidDateString('2026-11-25'), true);
      assert.equal(isValidDateString('2026-01-01'), true);
      assert.equal(isValidDateString('2026-12-31'), true);
    });

    it('handles leap day correctly for leap vs non-leap years', () => {
      assert.equal(isValidDateString('2024-02-29'), true);
      assert.equal(isValidDateString('2025-02-29'), false);
      assert.equal(isValidDateString('2000-02-29'), true);
      assert.equal(isValidDateString('1900-02-29'), false);
    });

    it('rejects calendar rollover dates like 2026-02-30 and 2026-04-31', () => {
      assert.equal(isValidDateString('2026-02-30'), false);
      assert.equal(isValidDateString('2026-04-31'), false);
      assert.equal(isValidDateString('2026-13-01'), false);
      assert.equal(isValidDateString('2026-00-10'), false);
    });

    it('rejects empty, malformed, and non-string inputs', () => {
      assert.equal(isValidDateString(''), false);
      assert.equal(isValidDateString(null), false);
      assert.equal(isValidDateString(undefined), false);
      assert.equal(isValidDateString(20261125), false);
      assert.equal(isValidDateString('2026/11/25'), false);
      assert.equal(isValidDateString('2026-1-5'), false);
      assert.equal(isValidDateString('not-a-date'), false);
    });
  });

  describe('isFutureDate', () => {
    it('returns false for past dates and today (UTC), true for future dates', () => {
      const now = new Date();
      const today = now.toISOString().slice(0, 10);
      const yesterday = new Date(now.getTime() - 86400000).toISOString().slice(0, 10);
      const tomorrow = new Date(now.getTime() + 86400000).toISOString().slice(0, 10);

      assert.equal(isFutureDate('2020-01-01'), false);
      assert.equal(isFutureDate(yesterday), false);
      assert.equal(isFutureDate(today), false);
      assert.equal(isFutureDate(tomorrow), true);
      assert.equal(isFutureDate('2999-12-31'), true);
    });
  });

  describe('validateReading', () => {
    const validDate = '2026-11-25';

    it('accepts a normal valid reading', () => {
      assert.deepEqual(
        validateReading({ date: validDate, slot: 'morning_fasting', value: 110 }),
        [],
      );
      assert.deepEqual(
        validateReading({ date: validDate, slot: 'after_dinner', value: '125' }),
        [],
      );
    });

    it('accepts boundary values 40 and 600', () => {
      assert.deepEqual(validateReading({ date: validDate, slot: 'morning_fasting', value: MIN_VALUE }), []);
      assert.deepEqual(validateReading({ date: validDate, slot: 'morning_fasting', value: MAX_VALUE }), []);
    });

    it('rejects out-of-range values 39 and 601', () => {
      const lowErrs = validateReading({ date: validDate, slot: 'morning_fasting', value: 39 });
      assert.equal(lowErrs.length, 1);
      assert.equal(lowErrs[0].field, 'value');

      const highErrs = validateReading({ date: validDate, slot: 'morning_fasting', value: 601 });
      assert.equal(highErrs.length, 1);
      assert.equal(highErrs[0].field, 'value');
    });

    it('rejects decimal, negative, and non-numeric values', () => {
      for (const badVal of [120.5, '120.5', -10, '-10', 'abc', NaN, null, undefined, '', '   ', [100], {}]) {
        const errs = validateReading({ date: validDate, slot: 'morning_fasting', value: badVal });
        assert.ok(errs.some((e) => e.field === 'value'), `Expected value error for ${JSON.stringify(badVal)}`);
      }
    });

    it('rejects invalid or missing slots', () => {
      for (const badSlot of ['', null, undefined, 'bedtime', 'MORNING_FASTING']) {
        const errs = validateReading({ date: validDate, slot: badSlot, value: 110 });
        assert.ok(errs.some((e) => e.field === 'slot'), `Expected slot error for ${String(badSlot)}`);
      }
      assert.equal(SLOTS.length, 4);
      assert.equal(Object.keys(SLOT_LABELS).length, 4);
    });

    it('rejects missing, malformed, rollover, and future dates', () => {
      assert.equal(validateReading({ date: '', slot: 'morning_fasting', value: 110 })[0].field, 'date');
      assert.equal(validateReading({ date: '2026-02-30', slot: 'morning_fasting', value: 110 })[0].field, 'date');
      assert.equal(validateReading({ date: '2999-01-01', slot: 'morning_fasting', value: 110 })[0].field, 'date');
    });

    it('rejects duplicate slot on the same day', () => {
      const existing = [{ slot: 'morning_fasting' }];
      const errs = validateReading({ date: validDate, slot: 'morning_fasting', value: 110 }, existing);
      assert.equal(errs.length, 1);
      assert.equal(errs[0].field, 'slot');
      assert.match(errs[0].message, /already have a reading/i);
    });

    it('rejects more than 4 readings per day when existing has MAX_PER_DAY entries', () => {
      assert.equal(MAX_PER_DAY, 4);
      const existing = [
        { slot: 'morning_fasting' },
        { slot: 'after_breakfast' },
        { slot: 'after_lunch' },
        { slot: 'after_dinner' },
      ];
      // Even if existing somehow had 4 items with a distinct slot check
      const existingOther = [{ slot: 'a' }, { slot: 'b' }, { slot: 'c' }, { slot: 'd' }];
      const errs = validateReading({ date: validDate, slot: 'after_dinner', value: 110 }, existingOther);
      assert.equal(errs.length, 1);
      assert.equal(errs[0].field, 'date');
      assert.match(errs[0].message, /at most 4 readings/i);

      // With standard 4 slots, trying any valid slot hits duplicate slot first
      const dupErrs = validateReading({ date: validDate, slot: 'after_dinner', value: 110 }, existing);
      assert.equal(dupErrs.length, 1);
      assert.equal(dupErrs[0].field, 'slot');
    });
  });
});

describe('reports.js', () => {
  describe('summarize', () => {
    it('computes count, highest, lowest, and average rounded to 1 decimal place', () => {
      assert.deepEqual(summarize([98, 142, 128, 115]), {
        count: 4,
        highest: 142,
        lowest: 98,
        average: 120.8,
      });
    });

    it('handles a single value', () => {
      assert.deepEqual(summarize([105]), {
        count: 1,
        highest: 105,
        lowest: 105,
        average: 105,
      });
    });

    it('returns zero count and null stats for empty or nullish input', () => {
      const expected = { count: 0, highest: null, lowest: null, average: null };
      assert.deepEqual(summarize([]), expected);
      assert.deepEqual(summarize(null), expected);
      assert.deepEqual(summarize(undefined), expected);
    });
  });
});

describe('routes/reports.js', () => {
  describe('previousMonthRange', () => {
    it('returns the full previous month mid-year', () => {
      assert.deepEqual(previousMonthRange('2026-07-15'), {
        start: '2026-06-01',
        end: '2026-06-30',
      });
      assert.deepEqual(previousMonthRange('2026-11-25'), {
        start: '2026-10-01',
        end: '2026-10-31',
      });
    });

    it('wraps January to December of the previous year', () => {
      assert.deepEqual(previousMonthRange('2026-01-10'), {
        start: '2025-12-01',
        end: '2025-12-31',
      });
    });

    it('handles February in leap years and non-leap years', () => {
      assert.deepEqual(previousMonthRange('2024-03-05'), {
        start: '2024-02-01',
        end: '2024-02-29',
      });
      assert.deepEqual(previousMonthRange('2026-03-05'), {
        start: '2026-02-01',
        end: '2026-02-28',
      });
    });
  });
});

describe('middleware/auth.js', () => {
  function mockRes() {
    const res = {
      statusCode: 200,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        return this;
      },
    };
    return res;
  }

  it('signs a valid JWT containing user id and email and verifies it in authMiddleware', () => {
    const token = signToken({ id: 'user-123', email: 'test@sweety.app' });
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = mockRes();
    let nextCalled = false;

    authMiddleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(req.user.id, 'user-123');
    assert.equal(req.user.email, 'test@sweety.app');
  });

  it('rejects requests with missing or non-Bearer Authorization header', () => {
    for (const headers of [{}, { authorization: '' }, { authorization: 'Basic abc123' }, { authorization: 'Bearer ' }]) {
      const req = { headers };
      const res = mockRes();
      let nextCalled = false;
      authMiddleware(req, res, () => {
        nextCalled = true;
      });
      assert.equal(nextCalled, false);
      assert.equal(res.statusCode, 401);
      assert.deepEqual(res.body, { error: 'Missing auth token' });
    }
  });

  it('rejects malformed tokens', () => {
    const req = { headers: { authorization: 'Bearer not.a.valid.jwt' } };
    const res = mockRes();
    let nextCalled = false;

    authMiddleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
    assert.deepEqual(res.body, { error: 'Invalid or expired token' });
  });

  it('rejects expired tokens, wrong-secret tokens, and tokens without string id', () => {
    const testSecret = process.env.JWT_SECRET || 'dev-only-secret-change-me';
    const expired = jwt.sign({ id: 'user-1', email: 'a@b.com' }, testSecret, { algorithm: 'HS256', expiresIn: -10 });
    const wrongSecret = jwt.sign({ id: 'user-1', email: 'a@b.com' }, 'wrong-secret', { algorithm: 'HS256' });
    const missingId = jwt.sign({ email: 'a@b.com' }, testSecret, { algorithm: 'HS256' });

    for (const token of [expired, wrongSecret, missingId]) {
      const req = { headers: { authorization: `Bearer ${token}` } };
      const res = mockRes();
      let nextCalled = false;
      authMiddleware(req, res, () => {
        nextCalled = true;
      });
      assert.equal(nextCalled, false);
      assert.equal(res.statusCode, 401);
      assert.deepEqual(res.body, { error: 'Invalid or expired token' });
    }
  });
});

describe('routes/readings.js serialize', () => {
  it('serializes Date and string reading_date and maps slot labels', () => {
    const d = new Date('2026-11-25T00:00:00.000Z');
    const serialized = serialize({
      id: 'id-1',
      reading_date: d,
      slot: 'morning_fasting',
      value_mg_dl: 95,
      created_at: 'c1',
      updated_at: 'u1',
    });
    assert.deepEqual(serialized, {
      id: 'id-1',
      date: '2026-11-25',
      slot: 'morning_fasting',
      slotLabel: 'Morning fasting',
      value: 95,
      createdAt: 'c1',
      updatedAt: 'u1',
    });

    const fallback = serialize({
      id: 'id-2',
      reading_date: '2026-11-24',
      slot: 'custom_slot',
      value_mg_dl: 120,
      created_at: 'c2',
      updated_at: 'u2',
    });
    assert.equal(fallback.date, '2026-11-24');
    assert.equal(fallback.slotLabel, 'custom_slot');
  });
});
