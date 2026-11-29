# ChurnGuard — Frontend
React + Vite + Tailwind CSS frontend for ChurnGuard, the Customer Churn Prediction & Retention Platform.

## Run
```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build
npm test           # vitest
```
Copy `.env.example` to `.env` and set `VITE_API_URL` (default `http://localhost:5001` — the backend).

## Pages
- `/login`, `/register` — JWT auth (token stored in localStorage, sent via Axios interceptor)
- `/` Dashboard — KPI cards, risk-distribution donut, churn-by-contract bar chart, avg-risk trend (from prediction history), high-risk table. All from `GET /api/dashboard` + `GET /api/predictions`.
- `/customers` — search / risk filter / sort, detail drawer with prediction probability, factor bars and retention actions (mark done), add-customer form, admin-only delete.
- `/upload` — drag-drop CSV upload (`POST /api/upload`), sample CSV download (`GET /api/upload/sample`), per-row import results.
- `/predictions` — prediction history table.
- `/settings` — profile, API base URL, backend/DB/ML health (`GET /api/health`).

Demo data is labelled in the UI: "Demo data — IBM Telco Customer Churn (public dataset)". Every data view has loading skeletons, an empty state and an error state. The sidebar collapses to a top bar on mobile.
