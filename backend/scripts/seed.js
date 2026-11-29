/* ChurnGuard seed — MANUAL ONLY (`npm run seed`). Never auto-runs.
 * Imports ~40 real IBM Telco Customer Churn rows (see data/DATA_SOURCE.md)
 * as demo customers, then batch-predicts them via the ML service if it is up.
 * If the ML service is down, customers are still imported as unscored and
 * the script reports that honestly instead of inventing scores.
 *
 * Usage:  MONGO_URI=... ML_SERVICE_URL=... node scripts/seed.js
 * Optional env: SEED_EMAIL / SEED_PASSWORD / SEED_NAME / SEED_COMPANY
 * (defaults create a demo admin account demo@churnguard.dev / demo12345).
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const User = require('../src/models/User');
const Customer = require('../src/models/Customer');
const Prediction = require('../src/models/Prediction');
const { toMlFeatures } = require('../src/models/Customer');
const { predictBatch } = require('../src/utils/mlClient');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/churnguard';

async function main() {
  const seedRows = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'seed-customers.json'), 'utf8'));
  await mongoose.connect(MONGO_URI);
  console.log(`Connected to ${MONGO_URI}`);

  const email = process.env.SEED_EMAIL || 'demo@churnguard.dev';
  let user = await User.findOne({ email });
  if (!user) {
    user = await User.create({
      name: process.env.SEED_NAME || 'Demo Admin',
      email,
      password: process.env.SEED_PASSWORD || 'demo12345',
      company: process.env.SEED_COMPANY || 'ChurnGuard Demo',
      role: 'admin',
    });
    console.log(`Created demo admin: ${email} (password from SEED_PASSWORD or default demo12345)`);
  } else {
    console.log(`Using existing user: ${email}`);
  }

  // Clear only this user's previous demo customers (by externalId set).
  const externalIds = seedRows.map((r) => r.externalId);
  await Customer.deleteMany({ owner: user._id, externalId: { $in: externalIds } });

  const customers = [];
  for (const row of seedRows) {
    const { actualChurn, ...rest } = row;
    customers.push(await Customer.create({ ...rest, actualChurn, owner: user._id }));
  }
  console.log(`Imported ${customers.length} demo customers (real IBM Telco rows)`);

  try {
    const results = await predictBatch(customers.map((c) => toMlFeatures(c)));
    for (let i = 0; i < customers.length; i++) {
      const r = results[i];
      await Prediction.create({
        customer: customers[i]._id, owner: user._id,
        churnProbability: r.churn_probability, riskLevel: r.risk_level,
        topFactors: (r.top_factors || []).map((f) => ({ feature: f.feature || f.name || 'unknown', contribution: typeof f.contribution === 'number' ? f.contribution : 0, value: f.value !== undefined ? f.value : null })),
      });
      customers[i].churnProbability = r.churn_probability;
      customers[i].riskLevel = r.risk_level;
      customers[i].status = r.risk_level === 'high' ? 'at-risk' : 'active';
      await customers[i].save();
    }
    const high = results.filter((r) => r.risk_level === 'high').length;
    console.log(`Batch-predicted ${results.length} customers (${high} high-risk)`);
  } catch (e) {
    console.log(`ML service unavailable (${e.message}) — customers imported unscored; run POST /api/predictions/batch later.`);
  }

  await mongoose.disconnect();
  console.log('Seed complete.');
}

main().catch((e) => { console.error('Seed failed:', e.message); process.exit(1); });
