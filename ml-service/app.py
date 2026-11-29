# ChurnGuard ML service — FastAPI app.
#
# Endpoints:
#   GET  /health       -> service + model status
#   GET  /model-info   -> model name, metrics, training set, feature list
#   POST /predict      -> single customer -> churn_probability, risk_level,
#                         top_factors
#   POST /predict-batch -> list of customers -> list of predictions
#
# Top-factors method (honest, NOT SHAP): for each encoded feature we take the
# model's global feature importance and multiply it by how far this
# customer's encoded value deviates from the mean of NON-churned customers in
# the held-out test set, normalised by that feature's non-churn std (floored
# at 1e-6; one-hot features have std < 1 so the deviation is effectively the
# raw |value - mean| scaled). The largest contributions are reported as the
# customer's top churn drivers, with the human-readable original feature name
# and the customer's actual value. This is a heuristic explanation, not a
# Shapley value — it is labelled as such in the response ("method" field).
#
# Risk levels: low < 0.35, medium 0.35–0.65, high > 0.65.
#
# Run:  uvicorn app:app --host 0.0.0.0 --port 8000   (from ml-service/)

import json
import os
from pathlib import Path
from typing import List, Literal

import joblib
import numpy as np
from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "model" / "churn_model.joblib"
METRICS_PATH = BASE_DIR / "model" / "metrics.json"
STATS_PATH = BASE_DIR / "model" / "reference_stats.json"

TOP_FACTORS_METHOD = (
    "heuristic: global feature importance x normalised deviation of this "
    "customer's encoded feature value from the non-churned customers' mean "
    "(test set). NOT SHAP."
)
RISK_THRESHOLDS = {"low_max": 0.35, "medium_max": 0.65}

app = FastAPI(title="ChurnGuard ML Service", version="1.0.0")

# Optional shared-secret auth for the predict endpoints. When ML_API_KEY is
# set (production), /predict and /predict-batch require the matching
# X-ML-Api-Key header (sent by the backend). When it is unset (local dev and
# pytest), the endpoints are open — the ML service is a backend-only service
# and is never exposed as a public API. /health stays public so Render's
# health checks and the backend's health ping always work.
ML_API_KEY = os.environ.get("ML_API_KEY") or None


def require_ml_key(x_ml_api_key: str | None = Header(default=None)):
    if ML_API_KEY and x_ml_api_key != ML_API_KEY:
        raise HTTPException(status_code=401, detail="Missing or invalid ML API key")
    return True

_model = None
_metrics = {}
_stats = {}


def load_artifacts():
    global _model, _metrics, _stats
    if MODEL_PATH.exists():
        _model = joblib.load(MODEL_PATH)
    if METRICS_PATH.exists():
        _metrics = json.loads(METRICS_PATH.read_text())
    if STATS_PATH.exists():
        _stats = json.loads(STATS_PATH.read_text())


load_artifacts()


# ---------------------------------------------------------------- inputs
class CustomerFeatures(BaseModel):
    tenure: int = Field(ge=0, le=200)
    MonthlyCharges: float = Field(ge=0)
    TotalCharges: float = Field(ge=0)
    SeniorCitizen: int = Field(ge=0, le=1)
    gender: Literal["Male", "Female"]
    Partner: Literal["Yes", "No"]
    Dependents: Literal["Yes", "No"]
    PhoneService: Literal["Yes", "No"]
    MultipleLines: Literal["Yes", "No", "No phone service"]
    InternetService: Literal["DSL", "Fiber optic", "No"]
    OnlineSecurity: Literal["Yes", "No", "No internet service"]
    OnlineBackup: Literal["Yes", "No", "No internet service"]
    DeviceProtection: Literal["Yes", "No", "No internet service"]
    TechSupport: Literal["Yes", "No", "No internet service"]
    StreamingTV: Literal["Yes", "No", "No internet service"]
    StreamingMovies: Literal["Yes", "No", "No internet service"]
    Contract: Literal["Month-to-month", "One year", "Two year"]
    PaperlessBilling: Literal["Yes", "No"]
    PaymentMethod: Literal[
        "Electronic check",
        "Mailed check",
        "Bank transfer (automatic)",
        "Credit card (automatic)",
    ]


class BatchRequest(BaseModel):
    customers: List[CustomerFeatures] = Field(min_length=1, max_length=500)


# ---------------------------------------------------------------- helpers
def risk_level(probability: float) -> str:
    if probability < RISK_THRESHOLDS["low_max"]:
        return "low"
    if probability <= RISK_THRESHOLDS["medium_max"]:
        return "medium"
    return "high"


def _readable_feature(encoded_name: str) -> str:
    # ColumnTransformer prefixes names like "num__tenure" / "cat__Contract_Month-to-month"
    return encoded_name.split("__", 1)[-1]


def top_factors(customer: CustomerFeatures, n: int = 3) -> list:
    """Global importance x per-customer deviation from non-churn mean."""
    if not _stats or _model is None:
        return []
    try:
        import pandas as pd

        row = pd.DataFrame([customer.model_dump()])
        encoded = _model.named_steps["preprocessor"].transform(row)
        if hasattr(encoded, "toarray"):
            encoded = encoded.toarray()
        x = np.asarray(encoded[0], dtype=float)
        importances = np.asarray(_stats["importances"], dtype=float)
        means = np.asarray(_stats["non_churn_mean"], dtype=float)
        stds = np.asarray(_stats["non_churn_std"], dtype=float)
        stds = np.where(stds < 1e-6, 1.0, stds)
        contributions = importances * np.abs(x - means) / stds
        order = np.argsort(contributions)[::-1][:n]
        raw = customer.model_dump()
        out = []
        for idx in order:
            if contributions[idx] <= 0:
                continue
            enc_name = _stats["encoded_features"][int(idx)]
            readable = _readable_feature(enc_name)
            # For one-hot (categorical) features the honest per-customer value
            # is the encoded 0/1, not the raw field value (e.g. a customer on
            # "Two year" has Contract_Month-to-month = 0). Numeric features
            # keep their raw value.
            if enc_name.startswith("cat__"):
                value = int(round(float(x[int(idx)])))
            else:
                base = readable.split("_")[0] if "_" in readable else readable
                value = raw.get(base, raw.get(readable))
            out.append(
                {
                    "feature": readable,
                    "contribution": round(float(contributions[idx]), 4),
                    "value": value,
                }
            )
        return out
    except Exception:
        return []


def predict_one(customer: CustomerFeatures) -> dict:
    if _model is None:
        raise HTTPException(status_code=503, detail="Model not loaded")
    import pandas as pd

    row = pd.DataFrame([customer.model_dump()])
    proba = float(_model.predict_proba(row)[0][1])
    return {
        "churn_probability": round(proba, 4),
        "risk_level": risk_level(proba),
        "top_factors": top_factors(customer),
        "top_factors_method": TOP_FACTORS_METHOD,
    }


# ---------------------------------------------------------------- routes
@app.get("/health")
def health():
    return {
        "status": "ok",
        "model_loaded": _model is not None,
        "model_name": _metrics.get("model_name"),
    }


@app.get("/model-info")
def model_info():
    if not _metrics:
        raise HTTPException(status_code=503, detail="Metrics not available")
    return {
        "model_name": _metrics.get("model_name"),
        "metrics": {
            "accuracy": _metrics.get("accuracy"),
            "precision": _metrics.get("precision"),
            "recall": _metrics.get("recall"),
            "f1": _metrics.get("f1"),
            "roc_auc": _metrics.get("roc_auc"),
        },
        "trained_on": _metrics.get("trained_on"),
        "n_samples": _metrics.get("n_samples"),
        "train_size": _metrics.get("train_size"),
        "test_size": _metrics.get("test_size"),
        "features": _metrics.get("features"),
        "comparison": _metrics.get("comparison"),
        "risk_thresholds": RISK_THRESHOLDS,
        "top_factors_method": TOP_FACTORS_METHOD,
    }


@app.post("/predict")
def predict(customer: CustomerFeatures, _authorized: bool = Depends(require_ml_key)):
    return predict_one(customer)


@app.post("/predict-batch")
def predict_batch(payload: BatchRequest, _authorized: bool = Depends(require_ml_key)):
    return {"predictions": [predict_one(c) for c in payload.customers]}
