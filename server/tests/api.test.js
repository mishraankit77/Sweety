// End-to-end smoke tests against an in-memory Postgres (pg-mem) so the
// full HTTP flow can be verified without a real database running.
// Run: npm test   (from server/)
if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = 'test';
}

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { newDb } = require('pg-mem');
const { createApp } = require('../src/app');

let server;
let base;
let pool;
let token;
let userBToken;

async function req(method, p, body, auth) {
  const res = await fetch(`${base}${p}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* 204 etc. */ }
  return { status: res.status, json, text, headers: res.headers };
}

before(async () => {
  const db = newDb();
  // pg-mem does not implement pgcrypto / gen_random_uuid(); register a
  // Node-side implementation for the test DB only. Production Postgres
  // runs the real migration unchanged.
  const { randomUUID } = require('node:crypto');
  db.public.registerFunction({
    name: 'gen_random_uuid',
    returns: 'uuid',
    impure: true,
    implementation: () => randomUUID(),
  });
  const sql = fs.readFileSync(path.join(__dirname, '..', 'migrations', '001_init.sql'), 'utf8')
    .replace('CREATE EXTENSION IF NOT EXISTS pgcrypto;', '');
  db.public.none(sql);
  const { Pool } = db.adapters.createPg();
  pool = new Pool();
  const app = createApp(pool);
  server = app.listen(0);
  await new Promise((r) => server.on('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;

  // Register two users; user B must never see user A's readings.
  const a = await req('POST', '/api/auth/register', { email: '  a@sweety.app ', password: 'password123' });
  assert.equal(a.status, 201, JSON.stringify(a));
  assert.equal(a.json.user.email, 'a@sweety.app');
  token = a.json.token;
  const b = await req('POST', '/api/auth/register', { email: 'b@sweety.app', password: 'password123' });
  userBToken = b.json.token;
});

after(() => server && server.close());

test('auth: login works, wrong password rejected, no token rejected', async () => {
  const ok = await req('POST', '/api/auth/login', { email: ' A@SWEETY.APP ', password: 'password123' });
  assert.equal(ok.status, 200);
  assert.ok(ok.json.token);
  const bad = await req('POST', '/api/auth/login', { email: 'a@sweety.app', password: 'wrongpass' });
  assert.equal(bad.status, 401);
  const noAuth = await req('GET', '/api/readings?date=2026-11-25');
  assert.equal(noAuth.status, 401);
});

test('readings: CRUD + all five validations', async () => {
  const date = '2026-11-25';
  const add = (slot, value, d = date) => req('POST', '/api/readings', { date: d, slot, value }, token);

  // 39 and 601 rejected; 40 and 600 accepted; 120.5 rejected (not whole).
  assert.equal((await add('morning_fasting', 39)).status, 400);
  assert.equal((await add('morning_fasting', 601)).status, 400);
  assert.equal((await add('morning_fasting', 120.5)).status, 400);
  assert.equal((await add('morning_fasting', null)).status, 400);
  assert.equal((await add('morning_fasting', 40)).status, 201);
  // Same slot twice on the same day rejected.
  assert.equal((await add('morning_fasting', 100)).status, 400);
  // Future date rejected.
  assert.equal((await add('after_breakfast', 120, '2999-01-01')).status, 400);
  // Fill the day: 4 different slots accepted, 5th reading rejected.
  assert.equal((await add('after_breakfast', 142)).status, 201);
  assert.equal((await add('after_lunch', 128)).status, 201);
  const fourth = await add('after_dinner', 115);
  assert.equal(fourth.status, 201);
  assert.equal((await add('morning_fasting', 110, '2026-11-25')).status, 400); // duplicate, also 4/day

  const list = await req('GET', `/api/readings?date=${date}`, null, token);
  assert.equal(list.status, 200);
  assert.equal(list.json.readings.length, 4);

  // Update: change the dinner value, then delete it.
  const dinner = list.json.readings.find((r) => r.slot === 'after_dinner');
  const updated = await req('PUT', `/api/readings/${dinner.id}`, { date, slot: 'after_dinner', value: 118 }, token);
  assert.equal(updated.status, 200);
  assert.equal(updated.json.reading.value, 118);
  assert.equal((await req('DELETE', `/api/readings/${dinner.id}`, null, token)).status, 204);
  const afterDelete = await req('GET', `/api/readings?date=${date}`, null, token);
  assert.equal(afterDelete.json.readings.length, 3);

  // Isolation: user B sees none of user A's readings and cannot mutate them.
  const bList = await req('GET', `/api/readings?date=${date}`, null, userBToken);
  assert.equal(bList.json.readings.length, 0);
  const remaining = afterDelete.json.readings[0];
  const bUpdate = await req('PUT', `/api/readings/${remaining.id}`, { date, slot: remaining.slot, value: 111 }, userBToken);
  assert.equal(bUpdate.status, 404);
  const bDelete = await req('DELETE', `/api/readings/${remaining.id}`, null, userBToken);
  assert.equal(bDelete.status, 404);
});

test('reports: daily / month-to-date / monthly compute correctly, empty state', async () => {
  // After the previous test, 2026-11-25 has values 40, 142, 128
  // (dinner 118 was deleted). Daily: count 3, highest 142, lowest 40, avg 103.3.
  const daily = await req('GET', '/api/reports/daily?date=2026-11-25', null, token);
  assert.equal(daily.status, 200);
  assert.deepEqual(
    { count: daily.json.count, highest: daily.json.highest, lowest: daily.json.lowest, average: daily.json.average },
    { count: 3, highest: 142, lowest: 40, average: 103.3 },
  );
  assert.equal(daily.json.readings.length, 3);

  const mtd = await req('GET', '/api/reports/month-to-date?date=2026-11-25', null, token);
  assert.equal(mtd.json.count, 3);
  assert.equal(mtd.json.from, '2026-11-01');

  const monthly = await req('GET', '/api/reports/monthly?date=2026-11-25', null, token);
  assert.equal(monthly.json.from, '2026-10-01');
  assert.equal(monthly.json.to, '2026-10-31');
  assert.equal(monthly.json.count, 0); // no October readings — empty state

  const empty = await req('GET', '/api/reports/daily?date=2026-11-20', null, token);
  assert.deepEqual(
    { count: empty.json.count, highest: empty.json.highest, lowest: empty.json.lowest, average: empty.json.average },
    { count: 0, highest: null, lowest: null, average: null },
  );
});

test('hardening: security headers and 16kb JSON body size limit', async () => {
  const health = await req('GET', '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(health.headers.get('x-frame-options'), 'DENY');
  assert.equal(health.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(health.headers.get('x-powered-by'), null);

  const oversized = await req('POST', '/api/auth/login', {
    email: 'a@sweety.app',
    password: 'x'.repeat(20 * 1024),
  });
  assert.equal(oversized.status, 413);
  assert.deepEqual(oversized.json, { error: 'Request payload is too large.' });
});

test('hardening: invalid reading date query, pre-1900 dates, invalid reading UUIDs, malformed body, and auth edge cases', async () => {
  const badDate = await req('GET', '/api/readings?date=not-a-date', null, token);
  assert.equal(badDate.status, 400);
  assert.deepEqual(badDate.json, { error: 'date must be in YYYY-MM-DD format.' });

  const rolloverGetDate = await req('GET', '/api/readings?date=2026-02-30', null, token);
  assert.equal(rolloverGetDate.status, 400);
  assert.deepEqual(rolloverGetDate.json, { error: 'date must be in YYYY-MM-DD format.' });

  const pre1900GetDate = await req('GET', '/api/readings?date=1899-12-31', null, token);
  assert.equal(pre1900GetDate.status, 400);
  assert.deepEqual(pre1900GetDate.json, { error: 'date must be in YYYY-MM-DD format.' });

  const rolloverReportDate = await req('GET', '/api/reports/daily?date=2026-02-30', null, token);
  assert.equal(rolloverReportDate.status, 400);

  const pre1900ReportDate = await req('GET', '/api/reports/daily?date=1899-12-31', null, token);
  assert.equal(pre1900ReportDate.status, 400);

  const badPostDate = await req('POST', '/api/readings', { date: 'not-a-date', slot: 'morning_fasting', value: 110 }, token);
  assert.equal(badPostDate.status, 400);
  assert.ok(Array.isArray(badPostDate.json.errors));

  const rolloverPostDate = await req('POST', '/api/readings', { date: '2026-02-30', slot: 'morning_fasting', value: 110 }, token);
  assert.equal(rolloverPostDate.status, 400);
  assert.ok(Array.isArray(rolloverPostDate.json.errors));

  const pre1900PostDate = await req('POST', '/api/readings', { date: '1899-12-31', slot: 'morning_fasting', value: 110 }, token);
  assert.equal(pre1900PostDate.status, 400);
  assert.ok(Array.isArray(pre1900PostDate.json.errors));

  const arrayValue = await req('POST', '/api/readings', { date: '2026-11-26', slot: 'morning_fasting', value: [100] }, token);
  assert.equal(arrayValue.status, 400);
  assert.ok(Array.isArray(arrayValue.json.errors));

  const badPutId = await req('PUT', '/api/readings/not-a-uuid', { date: '2026-11-25', slot: 'morning_fasting', value: 110 }, token);
  assert.equal(badPutId.status, 404);
  assert.deepEqual(badPutId.json, { error: 'Reading not found.' });

  const intPutId = await req('PUT', '/api/readings/123', { date: '2026-11-25', slot: 'morning_fasting', value: 110 }, token);
  assert.equal(intPutId.status, 404);
  assert.deepEqual(intPutId.json, { error: 'Reading not found.' });

  const badDeleteId = await req('DELETE', '/api/readings/not-a-uuid', null, token);
  assert.equal(badDeleteId.status, 404);
  assert.deepEqual(badDeleteId.json, { error: 'Reading not found.' });

  const list = await req('GET', '/api/readings?date=2026-11-25', null, token);
  const firstId = list.json.readings[0].id;
  const badPutDate = await req('PUT', `/api/readings/${firstId}`, { date: 'bad-date', slot: 'morning_fasting', value: 110 }, token);
  assert.equal(badPutDate.status, 400);
  assert.ok(Array.isArray(badPutDate.json.errors));

  const badRegister = await req('POST', '/api/auth/register', { email: ['arr@sweety.app'], password: ['1', '2', '3', '4', '5', '6', '7', '8'] });
  assert.equal(badRegister.status, 400);

  const blankPassRegister = await req('POST', '/api/auth/register', { email: 'blank@sweety.app', password: '        ' });
  assert.equal(blankPassRegister.status, 400);

  const longAsciiRegister = await req('POST', '/api/auth/register', { email: 'long@sweety.app', password: 'p'.repeat(73) });
  assert.equal(longAsciiRegister.status, 400);

  const longUtf8Register = await req('POST', '/api/auth/register', { email: 'utf8@sweety.app', password: 'é'.repeat(37) });
  assert.equal(longUtf8Register.status, 400);

  const badLogin = await req('POST', '/api/auth/login', { email: ['a@sweety.app'], password: { bad: true } });
  assert.equal(badLogin.status, 400);

  const blankPassLogin = await req('POST', '/api/auth/login', { email: 'a@sweety.app', password: '   ' });
  assert.equal(blankPassLogin.status, 400);

  const longPassLogin = await req('POST', '/api/auth/login', { email: 'a@sweety.app', password: 'p'.repeat(73) });
  assert.equal(longPassLogin.status, 400);

  const rawRes = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{invalid-json',
  });
  assert.equal(rawRes.status, 400);
});

test('hardening: PUT /:id returns 404 if row vanishes before UPDATE completes', async () => {
  const { randomUUID } = require('node:crypto');
  const fakeReadingId = randomUUID();
  const racePool = {
    async query(sql) {
      if (sql.startsWith('SELECT * FROM readings WHERE id')) {
        return { rows: [{ id: fakeReadingId }] };
      }
      if (sql.startsWith('SELECT slot FROM readings')) {
        return { rows: [] };
      }
      if (sql.startsWith('UPDATE readings')) {
        return { rows: [] };
      }
      throw new Error(`Unexpected query: ${sql}`);
    },
  };
  const raceApp = createApp(racePool);
  const raceServer = raceApp.listen(0);
  await new Promise((r) => raceServer.on('listening', r));
  try {
    const raceBase = `http://127.0.0.1:${raceServer.address().port}`;
    const res = await fetch(`${raceBase}/api/readings/${fakeReadingId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ date: '2026-11-25', slot: 'morning_fasting', value: 110 }),
    });
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { error: 'Reading not found.' });
  } finally {
    raceServer.close();
  }
});

test('hardening: /api/auth rate limits after 30 requests when NODE_ENV !== test', async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'development';
  const rlApp = createApp(pool);
  const rlServer = rlApp.listen(0);
  await new Promise((r) => rlServer.on('listening', r));
  try {
    const rlBase = `http://127.0.0.1:${rlServer.address().port}`;
    for (let i = 0; i < 30; i += 1) {
      const r = await fetch(`${rlBase}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      assert.equal(r.status, 400);
    }
    const blocked = await fetch(`${rlBase}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(blocked.status, 429);
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    rlServer.close();
  }
});

test('hardening: JWT_SECRET policy enforces production length >= 32, disallows unknown envs without secret, and hides export', () => {
  const authPath = require.resolve('../src/middleware/auth');
  const prevNodeEnv = process.env.NODE_ENV;
  const prevSecret = process.env.JWT_SECRET;
  const prevCached = require.cache[authPath];

  try {
    process.env.NODE_ENV = 'production';
    delete process.env.JWT_SECRET;
    delete require.cache[authPath];
    assert.throws(() => require(authPath), /JWT_SECRET/);

    process.env.JWT_SECRET = '   ';
    delete require.cache[authPath];
    assert.throws(() => require(authPath), /JWT_SECRET/);

    process.env.JWT_SECRET = '  short-secret-under-32-chars  ';
    delete require.cache[authPath];
    assert.throws(() => require(authPath), /32 characters/);

    delete process.env.NODE_ENV;
    delete process.env.JWT_SECRET;
    delete require.cache[authPath];
    assert.throws(() => require(authPath), /JWT_SECRET/);

    process.env.NODE_ENV = 'development';
    delete process.env.JWT_SECRET;
    delete require.cache[authPath];
    const devAuth = require(authPath);
    assert.equal(typeof devAuth.signToken, 'function');
    assert.equal('JWT_SECRET' in devAuth, false);

    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = `  ${'a'.repeat(32)}  `;
    delete require.cache[authPath];
    const prodAuth = require(authPath);
    assert.equal('JWT_SECRET' in prodAuth, false);
    const signed = prodAuth.signToken({ id: 'user-1', email: 'a@sweety.app' });
    let nextCalled = false;
    const reqMock = { headers: { authorization: `Bearer ${signed}` } };
    const resMock = { status: () => ({ json: () => {} }) };
    prodAuth.authMiddleware(reqMock, resMock, () => { nextCalled = true; });
    assert.equal(nextCalled, true);
    assert.equal(reqMock.user.id, 'user-1');
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;
    if (prevCached) require.cache[authPath] = prevCached;
    else delete require.cache[authPath];
  }
});
