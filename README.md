# ChurnGuard — Customer Churn Prediction & Retention Platform

A full-stack SaaS platform where a company imports its customer base (CSV upload or manual entry), a **real trained machine-learning model** scores every customer's churn risk, and the dashboard turns risk into action: revenue at risk, risk segments, per-customer churn drivers, and trackable retention playbooks.

Built by **Shruti Yadav** ([@yadavshruti6](https://github.com/yadavshruti6)) as a flagship MERN + AI project.

> **Demo data:** all seeded/sample customers come from the public **IBM Telco Customer Churn** dataset (7,043 rows) and are labelled "Demo data — IBM Telco Customer Churn (public dataset)" in the UI. The names/emails on demo rows are synthetic labels generated for the demo — the public dataset contains no names or emails.

## Live demo

| Service | URL | Status |
|---|---|---|
| Frontend (Vercel) | _TODO-live-url_ | ⏳ Not deployed yet — placeholder, do not use until deployment |
| Backend API (Render) | _TODO-live-url_ | ⏳ Not deployed yet — placeholder |
| ML service (Render) | _TODO-live-url_ | ⏳ Not deployed yet — placeholder |

> The links above are **placeholders**. Deployment steps are in [`../push-deploy-specs/DEPLOY_SPEC.md`](../push-deploy-specs/DEPLOY_SPEC.md). Nothing is live until those steps are completed and the URLs are replaced here.

## Features

- **JWT auth with roles** — register/login, 7-day JWT, `user` (default) and `admin` roles; customer deletion is admin-only.
- **Customer management** — create/list/search/filter (by risk) /sort/paginate customers, detail view with the latest prediction and its churn drivers.
- **Real ML predictions** — single predict per customer, batch predict for all unscored customers, full prediction history. If the ML service is down the API returns a real `503` — it never invents a score.
- **CSV import** — upload a CSV of customers; rows are validated per-row (errors reported per row, valid rows still import) and auto batch-predicted. A sample CSV (5 real telco rows) is downloadable from the app (`GET /api/upload/sample`).
- **Dashboard** — total customers, average churn risk, revenue at risk (Σ monthly charges of high-risk customers), risk distribution, churn by contract, monthly prediction trend, and a top high-risk customers table — all computed from stored data, never hardcoded.
- **Retention playbooks** — suggested actions derived from each customer's top churn factors (e.g. "Offer annual-plan discount" for a month-to-month, high-risk customer), plus manually created actions that can be marked done.
- **Validation & security** — `express-validator` on every write endpoint, rate-limited login, `helmet`, CORS restricted to the frontend origin, bcrypt password hashing (10 rounds).

## Architecture

```
┌─────────────────────────┐      axios + JWT       ┌──────────────────────────┐
│  Frontend (React/Vite)  │ ─────────────────────► │  Backend (Express)     │
│  localhost:5173         │  VITE_API_URL          │  localhost:5001        │
│  Tailwind + Recharts    │                        │  Mongoose · JWT ·      │
│  Login / Dashboard /    │                        │  multer CSV · validator│
│  Customers / Upload /   │                        └──────┬───────────┬───────┘
│  Predictions / Settings │                               │           │
└─────────────────────────┘                               │ MongoDB   │ HTTP
                                                  ┌───────▼───────┐ ┌─▼────────────┐
                                                  │  MongoDB      │ │ ML service   │
                                                  │  churnguard   │ │ FastAPI :8000│
                                                  │  Users,       │ │ Gradient-    │
                                                  │  Customers,   │ │ Boosting     │
                                                  │  Predictions, │ │ churn_model  │
                                                  │  Actions      │ │ .joblib      │
                                                  └───────────────┘ └──────────────┘
```

| Part | Stack | Port | Entry point |
|---|---|---|---|
| `frontend/` | React 19 + Vite + Tailwind + react-router-dom + Recharts + axios | 5173 | `npm run dev` |
| `backend/` | Node 20 + Express + Mongoose + JWT + bcryptjs + express-validator + multer | 5001 | `npm start` |
| `ml-service/` | Python 3.12 + FastAPI + scikit-learn + pandas + joblib + pytest | 8000 | `uvicorn app:app --host 0.0.0.0 --port 8000` |
| Database | MongoDB 8.x (`churnguard` database) | 27017 | local `mongod` or MongoDB Atlas M0 |

## The ML model — real, trained, honest

- **Dataset:** IBM Telco Customer Churn — 7,043 rows × 21 columns, source: <https://raw.githubusercontent.com/IBM/telco-customer-churn-on-icp4d/master/data/Telco-Customer-Churn.csv> (see `ml-service/DATA_SOURCE.md`). Churn rate 26.54%. `TotalCharges` had 11 blank values, median-imputed in the pipeline.
- **Training** (`ml-service/train.py`): one-hot encoding + median imputation, then **RandomForestClassifier and GradientBoostingClassifier trained and compared on a held-out test split; the better F1 wins**. The winner is saved to `ml-service/model/churn_model.joblib` with metrics in `ml-service/model/metrics.json`.
- **Winner: GradientBoostingClassifier** (test set n = 1,409; train n = 5,634):

| Metric | GradientBoosting (winner) | RandomForest |
|---|---|---|
| Accuracy | **0.8062** | 0.7615 |
| Precision | **0.6735** | 0.5436 |
| Recall | **0.5241** | 0.6337 |
| F1 | **0.5895** | 0.5852 |
| ROC-AUC | **0.8433** | 0.8201 |

- **Features (19, kept as-is from the telco schema so the model contract is never renamed):** `tenure, MonthlyCharges, TotalCharges, SeniorCitizen, gender, Partner, Dependents, PhoneService, MultipleLines, InternetService, OnlineSecurity, OnlineBackup, DeviceProtection, TechSupport, StreamingTV, StreamingMovies, Contract, PaperlessBilling, PaymentMethod`. The UI presents these in SaaS language (e.g. "Contract" = billing term) but the API never renames them.
- **Risk levels:** low < 0.35, medium 0.35–0.65, high > 0.65 churn probability.
- **No external AI service is used.** The predictions come only from the GradientBoosting model trained in this project on the IBM Telco dataset (see `ml-service/train.py`). No OpenAI/Anthropic/Gemini/any third-party AI API is called anywhere in the stack. The model is a scikit-learn pipeline saved as `churn_model.joblib`; the deployed ML service loads it at boot and never retrains.
- **Model selection:** RandomForest and GradientBoosting were both trained on the same 5,634-row train split and compared on the same 1,409-row held-out test split. GradientBoosting won on F1 (0.5895 vs 0.5852) and ROC-AUC (0.8433 vs 0.8201) and was selected, even though RandomForest had higher recall (0.6337 vs 0.5241) — the F1 rule was fixed before training, so the pick is not cherry-picked.
- **Limitations (honest):** recall is 0.5241 — about half of real churners are missed, so this is a prioritisation tool, not a guarantee; precision 0.6735 means roughly a third of "high-risk" flags are false alarms. The model was trained on telecom customers, so its probabilities transfer to other SaaS customer bases only approximately. Top factors are a heuristic explanation (importance × deviation), **not** SHAP values.
- **Top factors (honest method — NOT SHAP):** for each encoded feature, the model's global feature importance is multiplied by how far this customer's encoded value deviates from the mean of **non-churned** customers in the test set, normalised by that feature's non-churn standard deviation. The largest contributions are reported as the customer's top churn drivers, with the customer's actual value. This is a heuristic explanation, labelled as such in every API response (`top_factors_method` field) — it is **not** a Shapley value.

### Verified end-to-end (29 Nov 2026, local integration run)

The same high-risk profile scored **0.7115 / high** both when called directly on the ML service and when scored through the backend — exact match, proving the backend stores the real model's output. Batch profiles also matched exactly (0.0334 and 0.1819). Seeded demo data: 40 customers → 40 predictions, 4 high-risk, revenue at risk ₹332.65 (exactly the 4 high-risk customers' monthly charges summed).

## Setup

### Prerequisites

- Node.js ≥ 20, Python 3.12, MongoDB 8.x (local `mongod` or Atlas — see deployment spec)

### 1. ML service

```bash
cd ml-service
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # PORT=8000
uvicorn app:app --host 0.0.0.0 --port 8000
# check: curl http://localhost:8000/health
#        curl http://localhost:8000/model-info
```

To retrain (not needed for normal use — the trained model is committed):

```bash
python train.py   # writes model/churn_model.joblib + model/metrics.json
```

### 2. Backend

```bash
cd backend
npm install
cp .env.example .env
# Edit .env and set a REAL JWT_SECRET (generate one: openssl rand -hex 32)
#   PORT=5001
#   MONGO_URI=mongodb://localhost:27017/churnguard
#   JWT_SECRET=<generated secret — never commit this file>
#   ML_SERVICE_URL=http://localhost:8000
#   CORS_ORIGIN=http://localhost:5173
npm start
# check: curl http://localhost:5001/api/health   -> {"status":"ok","db":"connected","ml":"ok"}
```

Seed the demo data (manual only, never auto-runs):

```bash
npm run seed
# Creates demo admin demo@churnguard.dev / demo12345 and imports 40 real
# telco rows as demo customers, then batch-predicts them (40 predictions).
```

### 3. Frontend

```bash
cd frontend
npm install
cp .env.example .env        # VITE_API_URL=http://localhost:5001
npm run dev                  # http://localhost:5173
npm run build                # production build -> dist/
```

### Environment files

| File | Contents |
|---|---|
| `backend/.env.example` | `PORT`, `MONGO_URI`, `JWT_SECRET`, `ML_SERVICE_URL`, `ML_API_KEY`, `CORS_ORIGIN` |
| `ml-service/.env.example` | `PORT=8000`, `ML_API_KEY` (optional locally; required in production) |
| `frontend/.env.example` | `VITE_API_URL` |

`.env` files are gitignored. **Never commit a real `JWT_SECRET` or a real `MONGO_URI` with credentials.**

## API reference

Base URL: `http://localhost:5001` (backend). All routes except `/api/health` and `/api/auth/*` require `Authorization: Bearer <JWT>`.

### Auth

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Register (`name, email, password ≥ 8 chars, company`, optional `role`). Returns JWT + user. `201` |
| POST | `/api/auth/login` | Login (rate-limited, 20 / 15 min). Returns JWT + user. |
| GET | `/api/auth/me` | Current user. `401` without a token. |

### Health

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | `{status:"ok", db:"connected"\|"disconnected", ml:"ok"\|"down"}` — actually pings the ML service. |

### Customers

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/customers` | List (pagination, `search`, `risk` filter, `sort`). |
| POST | `/api/customers` | Create (validated telco feature fields + `name, email, company`). `201` |
| GET | `/api/customers/:id` | One customer + latest prediction + top factors. |
| PUT | `/api/customers/:id` | Update. |
| DELETE | `/api/customers/:id` | **Admin only** — regular users get `403`. Deletes the customer's predictions/actions too. |
| POST | `/api/customers/:id/predict` | Score with the real ML model, store Prediction, update `riskLevel`/`status`. |
| GET | `/api/customers/:id/actions` | Suggested retention playbook + stored actions. |
| POST | `/api/customers/:id/actions` | Create a retention action (`title`, optional `description`, `status: pending\|done`). `201` |

### Predictions & dashboard

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/predictions` | Prediction history, paginated (`risk`, `customer` filters). |
| POST | `/api/predictions/batch` | Predict all unscored customers (default) or `?scope=all`. |
| GET | `/api/dashboard` | `totalCustomers, avgChurnRisk, revenueAtRisk, highRiskCount, riskDistribution {low,medium,high,unscored}, churnByContract, topRiskCustomers, monthlyTrend`. |

### Upload & actions

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/upload` | Multipart CSV (`file` field). Returns `imported, predicted, errors[]` (per-row), `mlError`. Auto batch-predicts. `201` |
| GET | `/api/upload/sample` | Sample CSV — 5 real telco rows with `name/email/company` columns. |
| GET | `/api/actions` | All actions for the user (`status`, `customer` filters). |
| PATCH | `/api/actions/:id` | Update action, e.g. `{"status":"done"}`. |

### ML service (direct, `http://localhost:8000`)

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | `{status:"ok", model_loaded, model_name}` |
| GET | `/model-info` | Model name, metrics, comparison, `trained_on`, `n_samples`, features, risk thresholds, top-factors method. |
| POST | `/predict` | One feature object → `{churn_probability, risk_level, top_factors[], top_factors_method}`. Invalid input → `422`. |
| POST | `/predict-batch` | `{"customers": [...]}` → `{"predictions": [...]}`. Empty list → `422`. |

## Tests (all passing — verified 29 Nov 2026, after the improvement cycle)

| Suite | Command | Result |
|---|---|---|
| Backend (jest + supertest, mongodb-memory-server + stub ML) | `cd backend && npm test` | **25 / 25 passed** (incl. 2 new regression tests: no self-made admins, mass-assignment blocked) |
| ML service (pytest) | `cd ml-service && ./.venv/bin/python -m pytest` | **8 / 8 passed** (incl. new ML-API-key test) |
| Frontend (vitest + Testing Library) | `cd frontend && npm test` | **8 / 8 passed** (Login 3, Dashboard 3, Customers 2 — new) |
| Frontend production build | `cd frontend && npm run build` | **PASS** (1.71 s; route-level code-splitting — entry 327.78 kB, Dashboard chunk 427.33 kB, no chunk warning) |
| **Total** | | **41 / 41 tests passing + build PASS** |

Integration test (same date, real MongoDB 8.0.4 + real ML service + real backend + Vite dev server, all running together): register → login → `/me` (201/200/200), unauthenticated → `401`, invalid input → `400` (backend) / `422` (ML), single predict cross-checked against the ML service directly (exact match 0.7115), batch predict cross-checked (0.0334, 0.1819 — exact), CSV upload (5 imported, 5 predicted), dashboard totals reconciled against stored data, retention action created and marked done, admin-only delete (`403` for a regular user, `200` for an admin on their own customer), seed (40 customers / 40 predictions), ML API-key auth live-verified (`401` without/wrong key, `200` with key), mass-assignment attempt verified ignored (risk stayed `high`, probability stayed 0.7115).

### Bugs found in integration and fixed (improvement cycle 1)

1. **Batch predict 422 (critical):** the backend's batch client sent a bare JSON array to `/predict-batch`; FastAPI requires `{"customers": [...]}`. Fixed in `backend/src/utils/mlClient.js`; the backend test stub was updated to the same real contract.
2. **Self-assigned admin (critical security):** `POST /api/auth/register` accepted `role` from the request body, so anyone could register as admin. Register now always creates `role: 'user'`; admins are created directly in the DB / seed script. Regression test added.
3. **Mass assignment (security):** customer POST/PUT spread `req.body`, so a client could set `owner`, `riskLevel` or `churnProbability` (fake scores / ownership transfer). A field whitelist now governs both endpoints. Regression test added.
4. **ML service unauthenticated (security):** `/predict` and `/predict-batch` were open to anyone with the URL. An optional shared secret (`ML_API_KEY`, header `X-ML-Api-Key`) now guards them when set; the backend sends it automatically. `/health` stays public. Test added.
5. **Frontend read the wrong API response shape (critical UI):** Customers, Predictions, Dashboard and Upload all parsed a bare/inner shape the backend never returns, so with real data the tables/KPIs/charts rendered empty or zero. All four pages now unwrap the real `{success, data, pagination}` envelope (tolerant of the old shape), the Dashboard bar chart reads `avgRisk`/`total`, the trend reads prediction history, and the customer detail now shows the suggested retention playbook (previously fetched but never displayed) with working "Add" buttons. Factor bars now use `contribution`, not the raw feature value. New `Customers.test.jsx` proves the list renders from the real envelope.
6. **Frontend bundle:** route-level `React.lazy` code-splitting in `App.jsx` — entry chunk 787 kB → 327.78 kB, no more chunk-size warning.

## Security (verified, not just implemented)

- Passwords: bcryptjs, 10 rounds, hashed in a Mongoose `pre('save')` hook; `matchPassword` uses `bcrypt.compare`. The password hash is never returned (user queries use `.select('-password')`).
- Auth: JWT (7-day expiry, `JWT_SECRET` env; the server refuses to start without it), `protect` middleware verifies the token **and** loads the user from the DB, `adminOnly` gates deletes. Verified live: no token → `401`, wrong password → `401`, user delete → `403`, admin delete → `200`.
- Tokens: stored in `localStorage` (`churnguard_token`) and sent as `Bearer` via an axios interceptor; cleared on 401/logout. Known limitation: `localStorage` tokens are readable by any script on the page — an `httpOnly`-cookie session would be stronger; there is no XSS vector in the app's own code, but this is the honest residual risk.
- Validation: `express-validator` on every write endpoint (auth, customers, actions) + Mongoose enums/ranges; invalid input verified live → `400` (backend) / `422` (ML). CSV rows are validated per-row server-side.
- Rate limiting: login is rate-limited (20 attempts / 15 min per IP).
- CORS: restricted to a single origin (`CORS_ORIGIN`, the frontend URL).
- Secrets: grepped the whole repo — no real credentials in source (only the placeholder `change-me-generate-a-real-one` in `.env.example`, a `test-secret-for-jest-only` in tests, and the documented local-demo seed password `demo12345`, which must be changed before any public deployment). Both `.env` files are gitignored and are **not** in the push list.
- `npm audit` could not be run: the VM's npm registry proxy returns `403 policy_denied` on the audit endpoint for both backend and frontend — recorded honestly, not faked. Dependency versions are current majors (Express 4.21.2, Mongoose 8.9.5, React 19, Vite 8, FastAPI 0.165, scikit-learn 1.9.1); no known-vulnerable pinned version was spotted by inspection, but no audit tooling result exists — re-run `npm audit` on a direct connection before treating this as clean.

## Project structure

```
churnguard/
├── README.md                 # this file
├── .gitignore
├── frontend/                 # React + Vite + Tailwind
│   ├── src/pages/            # Login, Register, Dashboard, Customers, Upload, Predictions, Settings
│   ├── src/components/       # Layout, ProtectedRoute, ui
│   ├── src/context/          # AuthContext (JWT)
│   └── src/lib/api.js        # axios instance + JWT interceptor
├── backend/                  # Express + Mongoose
│   ├── src/routes/           # auth, customers, predictions, dashboard, upload, actions
│   ├── src/models/           # User, Customer, Prediction, Action
│   ├── src/utils/            # mlClient (ML service calls), retention (playbook suggestions)
│   ├── src/middleware/       # auth (protect/adminOnly), validate, errorHandler
│   ├── scripts/seed.js       # manual demo-data seed (40 real telco rows)
│   ├── data/seed-customers.json
│   └── tests/api.test.js     # 23 tests
└── ml-service/               # FastAPI + scikit-learn
    ├── app.py                # /health, /model-info, /predict, /predict-batch
    ├── train.py              # trains RF + GB, picks better F1, saves model + metrics
    ├── data/Telco-Customer-Churn.csv   # 948 KB, IBM public dataset
    ├── model/churn_model.joblib        # 144 KB, trained GradientBoosting pipeline
    ├── model/metrics.json
    ├── model/reference_stats.json      # non-churn means/stds + importances for top factors
    └── tests/test_app.py     # 7 tests
```

## Notes & limitations

- The model is trained on telecom-customer features; the product presents them in SaaS language in the UI, but the underlying feature names are never renamed in the API — a customer record is a telco-shaped feature vector by design.
- The frontend is a single-page app: deep routes (`/login`, `/dashboard`, …) all serve `index.html` and are routed client-side. This was verified over HTTP (200 on every route + the JS bundle loading); no visual/browser verification has been done yet — screenshots will be taken on the live deployment.
- Demo seed credentials (`demo@churnguard.dev` / `demo12345`) are for local demo only; change or remove them before any public deployment.
