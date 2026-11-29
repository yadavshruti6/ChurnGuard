// Client for the ChurnGuard ML service (FastAPI, ML_SERVICE_URL).
// No fallback / fake predictions: if the ML service is down, callers get a
// real 503-style error and must surface it, never invent a probability.

const ML_URL = () => (process.env.ML_SERVICE_URL || 'http://localhost:8000').replace(/\/$/, '');

async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(t);
  }
}

// Shared secret for the ML service (optional in local dev / tests, REQUIRED
// in production — see ml-service/app.py). Sent on every ML call when set.
function mlHeaders() {
  const h = { 'Content-Type': 'application/json' };
  if (process.env.ML_API_KEY) h['X-ML-Api-Key'] = process.env.ML_API_KEY;
  return h;
}

function mlUnavailableError(cause) {
  const err = new Error(`ML service unavailable: ${cause}`);
  err.statusCode = 503;
  err.mlDown = true;
  return err;
}

async function checkMlHealth(timeoutMs = 3000) {
  try {
    const res = await fetchWithTimeout(`${ML_URL()}/health`, {}, timeoutMs);
    if (!res.ok) return false;
    const data = await res.json().catch(() => ({}));
    return data.status === 'ok' || res.ok;
  } catch {
    return false;
  }
}

// features: plain object with the telco feature fields (see models/Customer).
// Returns { churn_probability, risk_level, top_factors } as served by ML.
async function predictOne(features) {
  let res;
  try {
    res = await fetchWithTimeout(`${ML_URL()}/predict`, {
      method: 'POST',
      headers: mlHeaders(),
      body: JSON.stringify(features),
    }, 10000);
  } catch (e) {
    throw mlUnavailableError(e.message);
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    const err = new Error(`ML service error (${res.status}): ${body.slice(0, 300)}`);
    err.statusCode = res.status === 422 ? 422 : 502;
    throw err;
  }
  const data = await res.json();
  return normalizePrediction(data);
}

async function predictBatch(featureList) {
  if (!featureList.length) return [];
  let res;
  try {
    // ML service contract: POST /predict-batch expects {"customers": [...]},
    // NOT a bare array (a bare array is a 422 from FastAPI/Pydantic).
    res = await fetchWithTimeout(`${ML_URL()}/predict-batch`, {
      method: 'POST',
      headers: mlHeaders(),
      body: JSON.stringify({ customers: featureList }),
    }, 30000);
  } catch (e) {
    throw mlUnavailableError(e.message);
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    const err = new Error(`ML service error (${res.status}): ${body.slice(0, 300)}`);
    err.statusCode = res.status === 422 ? 422 : 502;
    throw err;
  }
  const data = await res.json();
  const list = Array.isArray(data) ? data : data.predictions;
  if (!Array.isArray(list)) throw new Error('ML service returned an unexpected batch shape');
  return list.map(normalizePrediction);
}

function normalizePrediction(d) {
  const prob = typeof d.churn_probability === 'number'
    ? d.churn_probability
    : typeof d.probability === 'number' ? d.probability : null;
  if (prob === null || prob < 0 || prob > 1) {
    throw new Error('ML service returned an invalid churn_probability');
  }
  const risk = d.risk_level || d.riskLevel || (prob >= 0.7 ? 'high' : prob >= 0.4 ? 'medium' : 'low');
  return {
    churn_probability: prob,
    risk_level: String(risk).toLowerCase(),
    top_factors: Array.isArray(d.top_factors) ? d.top_factors : (d.topFactors || []),
  };
}

module.exports = { checkMlHealth, predictOne, predictBatch };
