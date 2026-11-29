const express = require('express');
const multer = require('multer');
const { parse } = require('csv-parse/sync');
const fs = require('fs');
const path = require('path');
const Customer = require('../models/Customer');
const { toMlFeatures } = require('../models/Customer');
const Prediction = require('../models/Prediction');
const { predictBatch } = require('../utils/mlClient');
const { applyPrediction } = require('./customers');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = file.mimetype === 'text/csv' || /\.csv$/i.test(file.originalname);
    cb(ok ? null : new Error('Only CSV files are accepted'), ok);
  },
});

// Columns accepted in an uploaded CSV (feature columns + identity columns).
const REQUIRED = ['name', 'email', 'tenure', 'MonthlyCharges', 'Contract', 'PaymentMethod', 'gender'];
const NUMERIC = ['tenure', 'MonthlyCharges', 'TotalCharges', 'SeniorCitizen'];

function parseRow(raw, rowNo) {
  const errors = [];
  const get = (k) => (raw[k] === undefined || raw[k] === '' ? undefined : String(raw[k]).trim());
  for (const col of REQUIRED) if (!get(col)) errors.push(`missing ${col}`);
  const email = get('email');
  if (email && !/^\S+@\S+\.\S+$/.test(email)) errors.push('invalid email');
  const doc = {
    name: get('name'), email: email ? email.toLowerCase() : undefined,
    company: get('company') || '',
    externalId: get('customerID') || get('externalId') || '',
    gender: get('gender'),
    SeniorCitizen: get('SeniorCitizen') !== undefined ? Number(get('SeniorCitizen')) : 0,
    Partner: get('Partner') || 'No', Dependents: get('Dependents') || 'No',
    tenure: get('tenure') !== undefined ? Number(get('tenure')) : undefined,
    PhoneService: get('PhoneService') || 'Yes',
    MultipleLines: get('MultipleLines') || 'No',
    InternetService: get('InternetService') || 'DSL',
    OnlineSecurity: get('OnlineSecurity') || 'No',
    OnlineBackup: get('OnlineBackup') || 'No',
    DeviceProtection: get('DeviceProtection') || 'No',
    TechSupport: get('TechSupport') || 'No',
    StreamingTV: get('StreamingTV') || 'No',
    StreamingMovies: get('StreamingMovies') || 'No',
    Contract: get('Contract'),
    PaperlessBilling: get('PaperlessBilling') || 'Yes',
    PaymentMethod: get('PaymentMethod'),
    MonthlyCharges: get('MonthlyCharges') !== undefined ? Number(get('MonthlyCharges')) : undefined,
    TotalCharges: get('TotalCharges') !== undefined && get('TotalCharges') !== '' ? Number(get('TotalCharges')) : null,
  };
  for (const n of NUMERIC) {
    if (doc[n] !== undefined && doc[n] !== null && Number.isNaN(doc[n])) errors.push(`${n} must be a number`);
  }
  if (doc.gender && !['Male', 'Female'].includes(doc.gender)) errors.push('gender must be Male or Female');
  if (doc.Contract && !['Month-to-month', 'One year', 'Two year'].includes(doc.Contract)) errors.push('Contract must be Month-to-month, One year or Two year');
  if (doc.PaymentMethod && !['Electronic check', 'Mailed check', 'Bank transfer (automatic)', 'Credit card (automatic)'].includes(doc.PaymentMethod)) errors.push('PaymentMethod is not a recognised value');
  if (doc.tenure !== undefined && (doc.tenure < 0 || doc.tenure > 200)) errors.push('tenure must be 0-200');
  return { doc, errors, rowNo };
}

// POST /api/upload — CSV import, per-row errors, then auto batch-predict.
router.post('/', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) { const e = new Error('No CSV file uploaded (field name: file)'); e.statusCode = 400; throw e; }
    let records;
    try {
      records = parse(req.file.buffer.toString('utf8'), { columns: true, skip_empty_lines: true, trim: true });
    } catch (e) {
      const err = new Error(`Could not parse CSV: ${e.message}`);
      err.statusCode = 400; throw err;
    }
    if (!records.length) { const e = new Error('CSV is empty'); e.statusCode = 400; throw e; }

    const imported = [];
    const errors = [];
    for (let i = 0; i < records.length; i++) {
      const { doc, errors: rowErrors, rowNo } = parseRow(records[i], i + 2); // +2: header + 1-based
      if (rowErrors.length) { errors.push({ row: rowNo, errors: rowErrors }); continue; }
      try {
        const customer = await Customer.create({ ...doc, owner: req.user._id });
        imported.push(customer);
      } catch (e) {
        errors.push({ row: rowNo, errors: [e.code === 11000 ? 'duplicate email for this account' : e.message] });
      }
    }

    // Auto batch-predict the newly imported rows (best effort: if ML is down,
    // rows stay unscored and the response says so — never fake scores).
    let predicted = 0;
    let mlError = null;
    if (imported.length) {
      try {
        const results = await predictBatch(imported.map((c) => toMlFeatures(c)));
        for (let i = 0; i < imported.length; i++) {
          const r = results[i];
          await Prediction.create({
            customer: imported[i]._id, owner: req.user._id,
            churnProbability: r.churn_probability, riskLevel: r.risk_level,
            topFactors: (r.top_factors || []).map((f) => ({ feature: f.feature || f.name || 'unknown', contribution: typeof f.contribution === 'number' ? f.contribution : 0, value: f.value !== undefined ? f.value : null })),
          });
          await applyPrediction(imported[i], r);
          predicted++;
        }
      } catch (e) {
        mlError = e.message;
      }
    }

    res.status(201).json({
      success: true,
      data: {
        imported: imported.length, predicted, errors,
        mlError, totalRows: records.length,
        message: mlError ? 'Imported, but ML prediction failed — customers are unscored' : 'Imported and predicted',
      },
    });
  } catch (e) { next(e); }
});

// GET /api/upload/sample — first 5 real telco rows mapped with name/email, labelled demo.
router.get('/sample', (req, res, next) => {
  try {
    const seedPath = path.join(__dirname, '..', '..', 'data', 'seed-customers.json');
    const rows = JSON.parse(fs.readFileSync(seedPath, 'utf8')).slice(0, 5);
    const header = 'name,email,company,gender,SeniorCitizen,Partner,Dependents,tenure,PhoneService,MultipleLines,InternetService,OnlineSecurity,OnlineBackup,DeviceProtection,TechSupport,StreamingTV,StreamingMovies,Contract,PaperlessBilling,PaymentMethod,MonthlyCharges,TotalCharges';
    const lines = rows.map((r) => [
      r.name, r.email, r.company, r.gender, r.SeniorCitizen, r.Partner, r.Dependents, r.tenure,
      r.PhoneService, r.MultipleLines, r.InternetService, r.OnlineSecurity, r.OnlineBackup,
      r.DeviceProtection, r.TechSupport, r.StreamingTV, r.StreamingMovies, r.Contract,
      r.PaperlessBilling, r.PaymentMethod, r.MonthlyCharges, r.TotalCharges,
    ].join(','));
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="churnguard-sample.csv"');
    // Plain CSV (no comment line) so the downloaded sample can be re-uploaded as-is.
    // The rows are labelled demo data in the UI/README: IBM Telco Customer Churn (public dataset).
    res.send(`${header}\n${lines.join('\n')}\n`);
  } catch (e) { next(e); }
});

module.exports = router;
