# ChurnGuard ML Service

Python FastAPI service that scores customer churn risk with a **real trained
model** on the IBM Telco Customer Churn dataset (7,043 rows, public — see
`DATA_SOURCE.md`).

## Model

- `train.py` preprocesses (median-impute `TotalCharges` blanks, one-hot encode
  categoricals), trains **RandomForestClassifier** and
  **GradientBoostingClassifier** on an 80/20 stratified split, and saves the
  higher-F1 winner to `model/churn_model.joblib` with `model/metrics.json`.
- **Winner (29 Nov 2026 run): GradientBoostingClassifier — accuracy 0.8062,
  precision 0.6735, recall 0.5241, F1 0.5895, ROC-AUC 0.8433** (test n=1,409).
  RandomForest scored F1 0.5852 / ROC-AUC 0.8201.
- Re-train any time with `python train.py` (uses the venv below).

## Top factors — honest method

`top_factors` is a **heuristic, not SHAP**: global feature importance × how far
this customer's encoded feature value deviates from the mean of non-churned
customers in the held-out test set (normalised by non-churn std). The response
says so explicitly in `top_factors_method`. Risk levels: low < 0.35,
medium 0.35–0.65, high > 0.65.

## Run

```bash
cd ml-service
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python train.py            # re-train (model + metrics already committed)
.venv/bin/uvicorn app:app --host 0.0.0.0 --port 8000
```

Or with Docker: `docker build -t churnguard-ml . && docker run -p 8000:8000 churnguard-ml`

## Endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/health` | `{"status":"ok","model_loaded":true,...}` |
| GET | `/model-info` | model name, metrics, training set, features, comparison |
| POST | `/predict` | one customer object → `churn_probability` (0–1), `risk_level`, `top_factors` |
| POST | `/predict-batch` | `{"customers":[...]}` (1–500) → `{"predictions":[...]}` |

Invalid input returns **422** (Pydantic validation).

## Tests

```bash
.venv/bin/pytest -v
```

7 tests: health, model-info metrics, predict schema/ranges, high-risk profile
scores higher than low-risk, batch length, invalid input → 422, empty batch → 422.
