const express = require('express');
const Customer = require('../models/Customer');
const { toMlFeatures } = require('../models/Customer');
const Prediction = require('../models/Prediction');
const { predictBatch } = require('../utils/mlClient');
const { applyPrediction } = require('./customers');

const router = express.Router();

// GET /api/predictions — history, paginated
router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const filter = { owner: req.user._id };
    if (req.query.risk && ['low', 'medium', 'high'].includes(req.query.risk)) filter.riskLevel = req.query.risk;
    if (req.query.customer) filter.customer = req.query.customer;
    const [total, predictions] = await Promise.all([
      Prediction.countDocuments(filter),
      Prediction.find(filter).populate('customer', 'name email company MonthlyCharges riskLevel')
        .sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    ]);
    res.json({
      success: true, data: predictions,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (e) { next(e); }
});

// POST /api/predictions/batch — predict all unscored customers by default,
// or all customers when ?scope=all. Calls the real ML service; if it is down
// the request fails honestly (503) and no fake scores are stored.
router.post('/batch', async (req, res, next) => {
  try {
    const scope = req.query.scope === 'all' ? 'all' : 'unscored';
    const filter = { owner: req.user._id };
    if (scope === 'unscored') filter.riskLevel = 'unscored';
    const customers = await Customer.find(filter).sort({ createdAt: 1 });
    if (!customers.length) {
      return res.json({ success: true, data: { predicted: 0, total: 0, scope, message: 'No customers to predict' } });
    }
    const results = await predictBatch(customers.map((c) => toMlFeatures(c)));
    if (results.length !== customers.length) {
      const err = new Error('ML service returned a different number of predictions than requested');
      err.statusCode = 502;
      throw err;
    }
    let predicted = 0;
    for (let i = 0; i < customers.length; i++) {
      const r = results[i];
      await Prediction.create({
        customer: customers[i]._id, owner: req.user._id,
        churnProbability: r.churn_probability, riskLevel: r.risk_level,
        topFactors: (r.top_factors || []).map((f) => ({
          feature: f.feature || f.name || 'unknown',
          contribution: typeof f.contribution === 'number' ? f.contribution : 0,
          value: f.value !== undefined ? f.value : null,
        })),
      });
      await applyPrediction(customers[i], r);
      predicted++;
    }
    res.json({ success: true, data: { predicted, total: customers.length, scope } });
  } catch (e) { next(e); }
});

module.exports = router;
