# ChurnGuard — Backend

Node 20+ / Express / Mongoose API for the ChurnGuard churn-prediction platform.
Port **5001**. Full contract: `../SELECTION_AND_SPEC.md` (in `flagship-project-2/`).

## Run

```bash
cp .env.example .env   # set a real JWT_SECRET; MONGO_URI, ML_SERVICE_URL, CORS_ORIGIN
npm install
npm run dev            # or: npm start
```

Requires MongoDB running locally (`mongodb://localhost:27017/churnguard`) or
`MONGO_URI` pointing at one. The ML service (FastAPI, default
`http://localhost:8000`) must be up for predictions; if it is down,
`/api/health` reports `ml: "down"` and prediction endpoints return **503**
— scores are never invented.

## Seed (manual only — never auto-runs)

```bash
npm run seed
```

Imports 40 real IBM Telco Customer Churn rows (`data/seed-customers.json`,
source in `data/DATA_SOURCE.md`) as demo customers for a demo admin
(`demo@churnguard.dev` / `demo12345` unless `SEED_*` env vars are set),
then batch-predicts them if the ML service is up.

## Tests

```bash
npm test   # jest + supertest, mongodb-memory-server, stub ML service
```

23 tests, all passing (29 Nov 2026): auth register/login/me + 401s, customer
CRUD + validation, single + batch predict, upload + per-row errors, retention
actions, dashboard, ML-down 503.

## Endpoints

| Method | Path | Auth |
|---|---|---|
| GET | `/api/health` | — (pings ML + DB) |
| POST | `/api/auth/register`, `/api/auth/login` | — (login rate-limited) |
| GET | `/api/auth/me` | JWT |
| GET/POST | `/api/customers` | JWT (pagination, search, `risk` filter, sort) |
| GET/PUT/DELETE | `/api/customers/:id` | JWT (DELETE: admin only) |
| POST | `/api/customers/:id/predict` | JWT |
| GET/POST | `/api/customers/:id/actions` | JWT |
| PATCH/GET | `/api/actions/:id`, `/api/actions` | JWT |
| POST | `/api/predictions/batch` (`?scope=all` or unscored) | JWT |
| GET | `/api/predictions` | JWT |
| GET | `/api/dashboard` | JWT |
| POST | `/api/upload` (multipart `file`, CSV) | JWT |
| GET | `/api/upload/sample` | JWT |
