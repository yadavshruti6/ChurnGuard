const express = require('express');
const { body } = require('express-validator');
const Customer = require('../models/Customer');
const { toMlFeatures } = require('../models/Customer');
const Prediction = require('../models/Prediction');
const Action = require('../models/Action');
const { validate } = require('../middleware/validate');
const { adminOnly } = require('../middleware/auth');
const { customerValidators } = require('./validators');
const { predictOne } = require('../utils/mlClient');
const { suggestActions } = require('../utils/retention');

const router = express.Router();

// Apply a stored prediction to its customer document.
async function applyPrediction(customer, pred) {
  customer.churnProbability = pred.churn_probability;
  customer.riskLevel = pred.risk_level;
  customer.status = pred.risk_level === 'high' ? 'at-risk' : 'active';
  await customer.save();
}

function serializeCustomer(c) {
  const o = c.toObject ? c.toObject() : c;
  return { ...o, monthlyRevenue: o.MonthlyCharges };
}

// Mass-assignment whitelist: only these fields may be set by a client.
// Previously POST/PUT spread req.body, so a client could set `owner`
// (ownership transfer), `riskLevel` / `churnProbability` (fake scores) or
// `actualChurn`. Server-managed fields are never client-settable.
const CUSTOMER_FIELDS = [
  'name', 'email', 'company', 'externalId', 'gender', 'SeniorCitizen',
  'Partner', 'Dependents', 'tenure', 'PhoneService', 'MultipleLines',
  'InternetService', 'OnlineSecurity', 'OnlineBackup', 'DeviceProtection',
  'TechSupport', 'StreamingTV', 'StreamingMovies', 'Contract',
  'PaperlessBilling', 'PaymentMethod', 'MonthlyCharges', 'TotalCharges',
  'status',
];
function pickCustomerFields(body = {}) {
  const out = {};
  for (const k of CUSTOMER_FIELDS) if (body[k] !== undefined) out[k] = body[k];
  return out;
}

// GET /api/customers — pagination, search, risk filter, sort
router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const { search, risk, sort } = req.query;
    const filter = { owner: req.user._id };
    if (risk && ['low', 'medium', 'high', 'unscored'].includes(risk)) filter.riskLevel = risk;
    if (search) {
      const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: rx }, { email: rx }, { company: rx }];
    }
    const sortMap = {
      newest: { createdAt: -1 }, oldest: { createdAt: 1 },
      risk_desc: { churnProbability: -1 }, risk_asc: { churnProbability: 1 },
      revenue_desc: { MonthlyCharges: -1 }, name_asc: { name: 1 },
    };
    const sortBy = sortMap[sort] || sortMap.newest;
    const [total, customers] = await Promise.all([
      Customer.countDocuments(filter),
      Customer.find(filter).sort(sortBy).skip((page - 1) * limit).limit(limit),
    ]);
    res.json({
      success: true,
      data: customers.map(serializeCustomer),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (e) { next(e); }
});

// POST /api/customers
router.post('/', customerValidators(true), validate, async (req, res, next) => {
  try {
    const customer = await Customer.create({ ...pickCustomerFields(req.body), owner: req.user._id });
    res.status(201).json({ success: true, data: serializeCustomer(customer) });
  } catch (e) { next(e); }
});

// GET /api/customers/:id — with latest prediction + factors
router.get('/:id', async (req, res, next) => {
  try {
    const customer = await Customer.findOne({ _id: req.params.id, owner: req.user._id });
    if (!customer) { const e = new Error('Customer not found'); e.statusCode = 404; throw e; }
    const latestPrediction = await Prediction.findOne({ customer: customer._id }).sort({ createdAt: -1 });
    res.json({ success: true, data: { ...serializeCustomer(customer), latestPrediction: latestPrediction || null } });
  } catch (e) { next(e); }
});

// PUT /api/customers/:id
router.put('/:id', customerValidators(false), validate, async (req, res, next) => {
  try {
    const updates = pickCustomerFields(req.body);
    if (updates.MonthlyCharges !== undefined) updates.monthlyRevenue = updates.MonthlyCharges;
    const customer = await Customer.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      updates,
      { new: true, runValidators: true }
    );
    if (!customer) { const e = new Error('Customer not found'); e.statusCode = 404; throw e; }
    res.json({ success: true, data: serializeCustomer(customer) });
  } catch (e) { next(e); }
});

// DELETE /api/customers/:id — admin only
router.delete('/:id', adminOnly, async (req, res, next) => {
  try {
    const customer = await Customer.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
    if (!customer) { const e = new Error('Customer not found'); e.statusCode = 404; throw e; }
    await Promise.all([
      Prediction.deleteMany({ customer: customer._id }),
      Action.deleteMany({ customer: customer._id }),
    ]);
    res.json({ success: true, message: 'Customer deleted' });
  } catch (e) { next(e); }
});

// POST /api/customers/:id/predict — calls ML service, stores Prediction, updates customer
router.post('/:id/predict', async (req, res, next) => {
  try {
    const customer = await Customer.findOne({ _id: req.params.id, owner: req.user._id });
    if (!customer) { const e = new Error('Customer not found'); e.statusCode = 404; throw e; }
    const result = await predictOne(toMlFeatures(customer));
    const prediction = await Prediction.create({
      customer: customer._id, owner: req.user._id,
      churnProbability: result.churn_probability, riskLevel: result.risk_level,
      topFactors: (result.top_factors || []).map((f) => ({
        feature: f.feature || f.name || 'unknown',
        contribution: typeof f.contribution === 'number' ? f.contribution : (typeof f.importance === 'number' ? f.importance : 0),
        value: f.value !== undefined ? f.value : null,
      })),
    });
    await applyPrediction(customer, result);
    res.json({ success: true, data: { prediction, customer: serializeCustomer(customer) } });
  } catch (e) { next(e); }
});

// GET /api/customers/:id/actions — suggested playbook + stored actions
router.get('/:id/actions', async (req, res, next) => {
  try {
    const customer = await Customer.findOne({ _id: req.params.id, owner: req.user._id });
    if (!customer) { const e = new Error('Customer not found'); e.statusCode = 404; throw e; }
    const latestPrediction = await Prediction.findOne({ customer: customer._id }).sort({ createdAt: -1 });
    const [stored] = [await Action.find({ customer: customer._id }).sort({ createdAt: -1 })];
    res.json({
      success: true,
      data: {
        suggested: suggestActions(customer, latestPrediction),
        actions: stored,
        latestPrediction: latestPrediction || null,
      },
    });
  } catch (e) { next(e); }
});

// POST /api/customers/:id/actions — create action
router.post(
  '/:id/actions',
  [
    body('title').trim().notEmpty().withMessage('title is required').isLength({ max: 300 }),
    body('description').optional().isString().trim().isLength({ max: 1000 }),
    body('status').optional().isIn(['pending', 'done']),
  ],
  validate,
  async (req, res, next) => {
    try {
      const customer = await Customer.findOne({ _id: req.params.id, owner: req.user._id });
      if (!customer) { const e = new Error('Customer not found'); e.statusCode = 404; throw e; }
      const action = await Action.create({
        customer: customer._id, owner: req.user._id,
        title: req.body.title, description: req.body.description || '',
        status: req.body.status || 'pending', source: 'manual',
      });
      res.status(201).json({ success: true, data: action });
    } catch (e) { next(e); }
  }
);

module.exports = router;
module.exports.applyPrediction = applyPrediction;
