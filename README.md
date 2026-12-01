# Sweety — Blood-glucose tracker

Kenpath take-home assignment (Junior Full Stack Developer). A blood-glucose
tracker: sign up / log in, record up to 4 readings a day (one per slot), and
see Daily, Month-to-date and Monthly reports.

**Stack:** Node.js + Express API, PostgreSQL, React (Vite) frontend.
Auth is bcrypt-hashed passwords + JWT; each user sees only their own readings.

## Features

- **Auth:** sign up / log in. Passwords are bcrypt-hashed, sessions are JWTs
  (7-day expiry). All reading/report routes require a token.
- **Readings CRUD:** date, slot, value in mg/dl. Slots: Morning fasting,
  After breakfast, After lunch, After dinner.
- **Validations (enforced server-side, mirrored in the UI):**
  - value is required and must be a whole number
  - value must be between 40 and 600 mg/dl
  - one reading per slot per day
  - at most 4 readings per day
  - date cannot be in the future
  - the database also enforces `UNIQUE(user_id, reading_date, slot)` and a
    `CHECK (value_mg_dl BETWEEN 40 AND 600)` as a backstop.
- **Reports:** highest, lowest, average (rounded to 1 decimal) + count.
  - Daily — the selected date, plus the list of that day's readings.
  - Month-to-date — 1st of the month up to the selected date.
  - Monthly — the whole previous calendar month relative to the selected date.
  - Empty periods show a friendly "No readings yet" state instead of numbers.

## Prerequisites

- Node.js 20+
- PostgreSQL 16 (or Docker — see below)

## Setup

```bash
cp .env.example .env
# edit .env: set DATABASE_URL and a long random JWT_SECRET
```

### Option A — Docker (recommended)

```bash
docker compose up --build
# DB on :5432, API on :4000, client on :5173
# The server container runs migrations on start.
# Seed demo data:
docker compose exec server npm run seed
```

### Option B — local Postgres

```bash
createdb sweety
cd server && npm install
npm run migrate   # applies migrations/001_init.sql
npm run seed      # demo user + sample readings
npm run dev       # API on http://localhost:4000

cd ../client && npm install
npm run dev       # app on http://localhost:5173
```

Demo account (after seeding): **demo@sweety.app / demo12345**

## Running tests

```bash
cd server
npm test
```

Tests run the full HTTP flow (auth, readings CRUD + all five validations,
reports, user isolation) against an in-memory Postgres (pg-mem) — no real
database needed. Hand-check for the seed data: the 2026-11-25 daily report
should be count 4, highest 142, lowest 98, average 120.8.

## API

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/api/health` | — | Health check |
| POST | `/api/auth/register` | — | `{email, password}` → `{user, token}` |
| POST | `/api/auth/login` | — | `{email, password}` → `{user, token}` |
| GET | `/api/readings?date=YYYY-MM-DD` | JWT | Readings for one day (default: today) |
| POST | `/api/readings` | JWT | `{date, slot, value}` |
| PUT | `/api/readings/:id` | JWT | `{date, slot, value}` |
| DELETE | `/api/readings/:id` | JWT | — |
| GET | `/api/reports/daily?date=` | JWT | Daily report + reading list |
| GET | `/api/reports/month-to-date?date=` | JWT | 1st of month → date |
| GET | `/api/reports/monthly?date=` | JWT | Whole previous calendar month |

Validation failures return `400` with `{ errors: [{ field, message }] }`.

## Project structure

```
sweety/
  server/            # Express + pg
    src/
      index.js       # entry point (real pg pool)
      app.js         # createApp(pool) — also used by tests with pg-mem
      db.js          # pg Pool from DATABASE_URL
      validation.js  # the five reading validations (shared rules)
      reports.js     # report maths (highest/lowest/average, 1 decimal)
      middleware/auth.js   # JWT verification
      routes/auth.js       # POST /api/auth/register, /login
      routes/readings.js   # GET/POST/PUT/DELETE /api/readings
      routes/reports.js    # GET /api/reports/daily|month-to-date|monthly
      migrate.js     # applies migrations/001_init.sql
      seed.js        # demo user + sample readings
    migrations/001_init.sql
    tests/api.test.js
  client/            # React + Vite
    src/
      App.jsx        # login/signup, readings, reports
      api.js         # fetch wrapper + session storage
      components/ReadingForm.jsx   # form with the same validations as UI errors
  docker-compose.yml # postgres + server + client
  .env.example
```

## Notes

**Assumptions**
- "Monthly" means the whole previous calendar month relative to the selected
  date (e.g. for 2026-11-25, 1–31 Oct 2026). This is stated in the UI as
  "Monthly (previous month)".
- Auth is JWT (Bearer token), stored in `localStorage` on the client.
- Dates are compared as calendar dates (UTC) so timezone never flips a
  "today" reading into the future.
- The demo user credentials are my own choice — the assignment did not
  specify them.

**Improvements with more time**
- Recharts line chart of readings over time (bonus) — marked with a TODO in
  the client.
- Pagination on `GET /api/readings` (`?page=&limit=`).
- Redis caching for reports, BullMQ daily-reminder job, Doctor role.
- Refresh tokens / shorter JWT expiry, rate limiting on auth endpoints.
- Polish the UI styling and add a mobile layout.
