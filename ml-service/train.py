# ChurnGuard ML service — training script.
#
# Trains on the real IBM Telco Customer Churn dataset (7,043 rows, public).
# Compares RandomForestClassifier vs GradientBoostingClassifier on a held-out
# stratified test split and saves the winner (higher F1) as a single
# sklearn Pipeline (preprocessing + model) plus metrics.json and
# reference_stats.json (per-encoded-feature non-churn means/stds, used by the
# API to explain per-customer top factors — see app.py for the method).
#
# Run:  python train.py   (from ml-service/, with the venv active)

import json
import os
from pathlib import Path

import joblib
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.metrics import (
    accuracy_score,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

BASE_DIR = Path(__file__).resolve().parent
DATA_PATH = BASE_DIR / "data" / "Telco-Customer-Churn.csv"
MODEL_DIR = BASE_DIR / "model"
MODEL_PATH = MODEL_DIR / "churn_model.joblib"
METRICS_PATH = MODEL_DIR / "metrics.json"
STATS_PATH = MODEL_DIR / "reference_stats.json"

# Feature schema — kept exactly as in the Telco dataset (see spec §2).
NUMERIC_FEATURES = ["tenure", "MonthlyCharges", "TotalCharges"]
CATEGORICAL_FEATURES = [
    "gender",
    "Partner",
    "Dependents",
    "PhoneService",
    "MultipleLines",
    "InternetService",
    "OnlineSecurity",
    "OnlineBackup",
    "DeviceProtection",
    "TechSupport",
    "StreamingTV",
    "StreamingMovies",
    "Contract",
    "PaperlessBilling",
    "PaymentMethod",
]
FEATURES = NUMERIC_FEATURES + ["SeniorCitizen"] + CATEGORICAL_FEATURES
TARGET = "Churn"


def build_pipeline(model):
    numeric = Pipeline(
        steps=[("imputer", SimpleImputer(strategy="median"))]
    )
    categorical = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("onehot", OneHotEncoder(handle_unknown="ignore")),
        ]
    )
    preprocessor = ColumnTransformer(
        transformers=[
            ("num", numeric, NUMERIC_FEATURES + ["SeniorCitizen"]),
            ("cat", categorical, CATEGORICAL_FEATURES),
        ]
    )
    return Pipeline(steps=[("preprocessor", preprocessor), ("model", model)])


def evaluate(y_true, y_pred, y_proba):
    return {
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "precision": round(float(precision_score(y_true, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, y_pred, zero_division=0)), 4),
        "f1": round(float(f1_score(y_true, y_pred, zero_division=0)), 4),
        "roc_auc": round(float(roc_auc_score(y_true, y_proba)), 4),
    }


def main():
    df = pd.read_csv(DATA_PATH)
    print(f"Loaded {len(df)} rows x {len(df.columns)} cols from {DATA_PATH}")
    assert len(df) == 7043, f"Expected 7043 rows, got {len(df)}"
    assert len(df.columns) == 21, f"Expected 21 cols, got {len(df.columns)}"

    # TotalCharges has blank strings for brand-new customers -> NaN, median-imputed
    # inside the pipeline. Coerce here so the column is numeric.
    df["TotalCharges"] = pd.to_numeric(df["TotalCharges"], errors="coerce")
    n_blank = int(df["TotalCharges"].isna().sum())
    print(f"TotalCharges blanks coerced to NaN: {n_blank}")

    df[TARGET] = (df[TARGET] == "Yes").astype(int)
    X = df[FEATURES]
    y = df[TARGET]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=42, stratify=y
    )
    print(f"Train: {len(X_train)}  Test: {len(X_test)}  "
          f"Churn rate overall: {y.mean():.4f}")

    candidates = {
        "RandomForestClassifier": RandomForestClassifier(
            n_estimators=300, random_state=42, n_jobs=-1, class_weight="balanced"
        ),
        "GradientBoostingClassifier": GradientBoostingClassifier(random_state=42),
    }

    results = {}
    fitted = {}
    for name, model in candidates.items():
        pipe = build_pipeline(model)
        pipe.fit(X_train, y_train)
        proba = pipe.predict_proba(X_test)[:, 1]
        pred = (proba >= 0.5).astype(int)
        results[name] = evaluate(y_test, pred, proba)
        fitted[name] = pipe
        print(f"{name}: {results[name]}")

    winner_name = max(results, key=lambda k: results[k]["f1"])
    winner = fitted[winner_name]
    print(f"Winner (higher F1): {winner_name}")

    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(winner, MODEL_PATH)
    print(f"Saved model to {MODEL_PATH} "
          f"({os.path.getsize(MODEL_PATH) / 1e6:.2f} MB)")

    # Encoded feature names + global importances + non-churn reference stats,
    # used by app.py for honest per-customer top factors.
    preprocessor = winner.named_steps["preprocessor"]
    encoded_names = list(preprocessor.get_feature_names_out())
    importances = winner.named_steps["model"].feature_importances_.tolist()

    X_test_enc = preprocessor.transform(X_test)
    if hasattr(X_test_enc, "toarray"):
        X_test_enc = X_test_enc.toarray()
    non_churn = X_test_enc[y_test.values == 0]
    stats = {
        "encoded_features": encoded_names,
        "importances": importances,
        "non_churn_mean": non_churn.mean(axis=0).tolist(),
        "non_churn_std": non_churn.std(axis=0).tolist(),
    }
    with open(STATS_PATH, "w") as f:
        json.dump(stats, f, indent=2)

    metrics = {
        "model_name": winner_name,
        "trained_on": "IBM Telco Customer Churn (public dataset, 7,043 rows)",
        "n_samples": int(len(df)),
        "test_size": int(len(X_test)),
        "train_size": int(len(X_train)),
        "features": FEATURES,
        "comparison": results,
        **results[winner_name],
    }
    with open(METRICS_PATH, "w") as f:
        json.dump(metrics, f, indent=2)
    print(f"Saved metrics to {METRICS_PATH}")
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()
