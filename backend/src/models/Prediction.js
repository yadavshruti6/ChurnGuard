const mongoose = require('mongoose');

const factorSchema = new mongoose.Schema(
  { feature: { type: String, required: true }, contribution: { type: Number, default: 0 }, value: { type: mongoose.Schema.Types.Mixed } },
  { _id: false }
);

const predictionSchema = new mongoose.Schema(
  {
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    churnProbability: { type: Number, required: true, min: 0, max: 1 },
    riskLevel: { type: String, enum: ['low', 'medium', 'high'], required: true },
    topFactors: { type: [factorSchema], default: [] },
    modelVersion: { type: String, default: '' },
  },
  { timestamps: true }
);

predictionSchema.index({ owner: 1, createdAt: -1 });
predictionSchema.index({ customer: 1, createdAt: -1 });

module.exports = mongoose.model('Prediction', predictionSchema);
