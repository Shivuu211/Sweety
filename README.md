# Sweety — Blood Glucose Tracker

Sweety is a small full-stack app for recording up to four daily blood glucose readings and viewing daily, month-to-date, and previous-month summaries. It uses React/Vite, Node.js/Express, and PostgreSQL.

## Requirements

- Node.js 20+
- PostgreSQL 14+
- npm

## Setup

1. Create a PostgreSQL database:

   ```sql
   CREATE DATABASE sweety;
   ```

2. Copy `.env.example` to `.env` and set `DATABASE_URL` and a long random `JWT_SECRET`. Set `VITE_API_URL` if the API is not at `http://localhost:4000/api`.
3. Install dependencies from the repository root:

   ```bash
   npm install
   ```

4. Create the tables:

   ```bash
   psql "postgresql://postgres:password@localhost:5432/sweety" -f server/db/schema.sql
   ```

5. (Optional) Create the demo account and sample readings:

   ```bash
   npm run seed -w server
   ```

   Set `DEMO_EMAIL` and `DEMO_PASSWORD` in `.env` to choose the seeded account credentials. If unset, the seed script uses `demo@sweety.local` / `demo-password-123`; these public demo defaults are not for deployed environments.

## Run

Run both services in development from the root:

```bash
npm run dev
```

- Web app: <http://localhost:5173>
- API: <http://localhost:4000/api>

Or run separately with `npm run dev -w server` and `npm run dev -w client`. For a production client bundle, run `npm run build`; start the API with `npm start`.

## Tests

```bash
npm test
```

The focused Node test suite covers reading input/date validation and report date boundaries. A production frontend build can be checked with `npm run build`.

## API overview

- `POST /api/auth/signup`, `POST /api/auth/login`
- `GET /api/readings?date=YYYY-MM-DD`, `POST /api/readings`
- `PUT /api/readings/:id`, `DELETE /api/readings/:id`
- `GET /api/reports?date=YYYY-MM-DD`

Reading and report endpoints require `Authorization: Bearer <token>`. Readings are scoped to the logged-in user.

## Notes

- Dates are stored as PostgreSQL `DATE` values and interpreted as UTC calendar dates; future dates are checked against the server's UTC date.
- PostgreSQL `DATE` values are returned as `YYYY-MM-DD` strings so client timezone offsets cannot shift a reading to the previous day.
- The maximum-four-per-day rule is serialized per user during reading creation. Slot uniqueness and value bounds are also enforced by PostgreSQL.
- Report averages are rounded to one decimal place. Daily reports use the selected date; Month-to-Date covers the current UTC month through today, independent of the selected date; Previous Month covers the full calendar month before the current UTC month.
- Passwords use bcrypt hashing; authentication tokens expire after seven days and are stored in browser local storage.
- With more time, I would add API integration tests against an isolated test database, token refresh/revocation, password reset, and frontend component tests.

## Screenshots / demo

Capture a short screen recording after starting the app to show signup/login, adding/editing/deleting readings, and changing the report date. (No recordings are included in this source workspace.)
