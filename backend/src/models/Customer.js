const mongoose = require('mongoose');

// Feature fields are the IBM Telco Customer Churn fields, kept as-is so the
// ML model contract is never renamed (see SELECTION_AND_SPEC.md §2).
const YES_NO = ['Yes', 'No'];
const YES_NO_NA = ['Yes', 'No', 'No internet service', 'No phone service'];

const customerSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true, maxlength: 120 },
    email: {
      type: String, required: [true, 'Email is required'], trim: true, lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email'],
    },
    company: { type: String, trim: true, maxlength: 120, default: '' },
    externalId: { type: String, trim: true, default: '' },
    // ML features
    gender: { type: String, enum: ['Male', 'Female'], required: true },
    SeniorCitizen: { type: Number, enum: [0, 1], default: 0 },
    Partner: { type: String, enum: YES_NO, default: 'No' },
    Dependents: { type: String, enum: YES_NO, default: 'No' },
    tenure: { type: Number, required: true, min: 0, max: 200 },
    PhoneService: { type: String, enum: YES_NO, default: 'Yes' },
    MultipleLines: { type: String, enum: ['Yes', 'No', 'No phone service'], default: 'No' },
    InternetService: { type: String, enum: ['DSL', 'Fiber optic', 'No'], default: 'DSL' },
    OnlineSecurity: { type: String, enum: YES_NO_NA, default: 'No' },
    OnlineBackup: { type: String, enum: YES_NO_NA, default: 'No' },
    DeviceProtection: { type: String, enum: YES_NO_NA, default: 'No' },
    TechSupport: { type: String, enum: YES_NO_NA, default: 'No' },
    StreamingTV: { type: String, enum: YES_NO_NA, default: 'No' },
    StreamingMovies: { type: String, enum: YES_NO_NA, default: 'No' },
    Contract: { type: String, enum: ['Month-to-month', 'One year', 'Two year'], required: true },
    PaperlessBilling: { type: String, enum: YES_NO, default: 'Yes' },
    PaymentMethod: {
      type: String,
      enum: ['Electronic check', 'Mailed check', 'Bank transfer (automatic)', 'Credit card (automatic)'],
      required: true,
    },
    MonthlyCharges: { type: Number, required: true, min: 0 },
    TotalCharges: { type: Number, min: 0, default: null },
    // Derived / stored prediction state
    monthlyRevenue: { type: Number, min: 0 },
    status: { type: String, enum: ['active', 'churned', 'at-risk'], default: 'active' },
    riskLevel: { type: String, enum: ['low', 'medium', 'high', 'unscored'], default: 'unscored' },
    churnProbability: { type: Number, min: 0, max: 1, default: null },
    actualChurn: { type: String, enum: ['Yes', 'No', ''], default: '' }, // demo data only
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

customerSchema.index({ owner: 1, email: 1 }, { unique: true });
customerSchema.index({ owner: 1, name: 'text', email: 'text', company: 'text' });

customerSchema.pre('save', function syncRevenue(next) {
  if (this.MonthlyCharges != null) this.monthlyRevenue = this.MonthlyCharges;
  if (this.TotalCharges == null && this.MonthlyCharges != null) {
    this.TotalCharges = Math.round(this.MonthlyCharges * this.tenure * 100) / 100;
  }
  next();
});

function toMlFeatures(c) {
  return {
    tenure: c.tenure,
    MonthlyCharges: c.MonthlyCharges,
    TotalCharges: c.TotalCharges ?? c.MonthlyCharges * c.tenure,
    Contract: c.Contract,
    PaymentMethod: c.PaymentMethod,
    InternetService: c.InternetService,
    OnlineSecurity: c.OnlineSecurity,
    OnlineBackup: c.OnlineBackup,
    DeviceProtection: c.DeviceProtection,
    TechSupport: c.TechSupport,
    StreamingTV: c.StreamingTV,
    StreamingMovies: c.StreamingMovies,
    PaperlessBilling: c.PaperlessBilling,
    gender: c.gender,
    SeniorCitizen: c.SeniorCitizen,
    Partner: c.Partner,
    Dependents: c.Dependents,
    PhoneService: c.PhoneService,
    MultipleLines: c.MultipleLines,
  };
}

module.exports = mongoose.model('Customer', customerSchema);
module.exports.toMlFeatures = toMlFeatures;
