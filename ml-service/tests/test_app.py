"""Tests for the ChurnGuard ML service API."""

from fastapi.testclient import TestClient

from app import app

client = TestClient(app)

# A genuine Telco row (first row of the dataset, customer 7590-VHVEG):
# Female, 0, No, No, tenure 1, No phone service, DSL, Month-to-month, 29.85/29.85
SAMPLE_CUSTOMER = {
    "tenure": 1,
    "MonthlyCharges": 29.85,
    "TotalCharges": 29.85,
    "SeniorCitizen": 0,
    "gender": "Female",
    "Partner": "Yes",
    "Dependents": "No",
    "PhoneService": "No",
    "MultipleLines": "No phone service",
    "InternetService": "DSL",
    "OnlineSecurity": "No",
    "OnlineBackup": "Yes",
    "DeviceProtection": "No",
    "TechSupport": "No",
    "StreamingTV": "No",
    "StreamingMovies": "No",
    "Contract": "Month-to-month",
    "PaperlessBilling": "Yes",
    "PaymentMethod": "Electronic check",
}

HIGH_RISK_CUSTOMER = {
    **SAMPLE_CUSTOMER,
    "tenure": 2,
    "MonthlyCharges": 89.1,
    "TotalCharges": 178.2,
    "InternetService": "Fiber optic",
    "OnlineSecurity": "No",
    "TechSupport": "No",
    "PaymentMethod": "Electronic check",
}


def test_health():
    r = client.get("/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["model_loaded"] is True


def test_model_info():
    r = client.get("/model-info")
    assert r.status_code == 200
    body = r.json()
    assert body["model_name"] in (
        "RandomForestClassifier",
        "GradientBoostingClassifier",
    )
    metrics = body["metrics"]
    for key in ("accuracy", "precision", "recall", "f1", "roc_auc"):
        assert key in metrics
        assert 0.0 <= metrics[key] <= 1.0
    assert body["n_samples"] == 7043
    assert body["test_size"] == 1409
    assert len(body["features"]) == 19
    assert "comparison" in body


def test_predict_schema_and_ranges():
    r = client.post("/predict", json=SAMPLE_CUSTOMER)
    assert r.status_code == 200
    body = r.json()
    assert 0.0 <= body["churn_probability"] <= 1.0
    assert body["risk_level"] in ("low", "medium", "high")
    assert isinstance(body["top_factors"], list)
    assert len(body["top_factors"]) >= 1
    for f in body["top_factors"]:
        assert "feature" in f and "contribution" in f and "value" in f
        assert f["contribution"] > 0
    assert "SHAP" not in body["top_factors_method"] or "NOT SHAP" in body["top_factors_method"]


def test_predict_high_risk_profile_scores_higher():
    low = client.post("/predict", json=SAMPLE_CUSTOMER).json()
    high = client.post("/predict", json=HIGH_RISK_CUSTOMER).json()
    assert high["churn_probability"] > low["churn_probability"]


def test_predict_batch_length_matches():
    payload = {"customers": [SAMPLE_CUSTOMER, HIGH_RISK_CUSTOMER, SAMPLE_CUSTOMER]}
    r = client.post("/predict-batch", json=payload)
    assert r.status_code == 200
    preds = r.json()["predictions"]
    assert len(preds) == 3
    for p in preds:
        assert 0.0 <= p["churn_probability"] <= 1.0
        assert p["risk_level"] in ("low", "medium", "high")


def test_predict_invalid_input_422():
    bad = {**SAMPLE_CUSTOMER, "Contract": "Five year"}  # not a valid enum value
    r = client.post("/predict", json=bad)
    assert r.status_code == 422

    missing = {k: v for k, v in SAMPLE_CUSTOMER.items() if k != "tenure"}
    r = client.post("/predict", json=missing)
    assert r.status_code == 422

    wrong_type = {**SAMPLE_CUSTOMER, "tenure": "many"}
    r = client.post("/predict", json=wrong_type)
    assert r.status_code == 422


def test_predict_batch_empty_422():
    r = client.post("/predict-batch", json={"customers": []})
    assert r.status_code == 422


def test_predict_api_key_enforced_when_configured(monkeypatch):
    """When ML_API_KEY is set, /predict requires the matching header."""
    import app as app_module

    monkeypatch.setattr(app_module, "ML_API_KEY", "test-key-123")
    r = client.post("/predict", json=SAMPLE_CUSTOMER)
    assert r.status_code == 401
    r = client.post("/predict", json=SAMPLE_CUSTOMER, headers={"X-ML-Api-Key": "wrong"})
    assert r.status_code == 401
    r = client.post("/predict", json=SAMPLE_CUSTOMER, headers={"X-ML-Api-Key": "test-key-123"})
    assert r.status_code == 200
    assert 0.0 <= r.json()["churn_probability"] <= 1.0
