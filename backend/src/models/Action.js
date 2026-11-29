const mongoose = require('mongoose');

const actionSchema = new mongoose.Schema(
  {
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: [true, 'Title is required'], trim: true, maxlength: 300 },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    source: { type: String, enum: ['suggested', 'manual'], default: 'manual' },
    status: { type: String, enum: ['pending', 'done'], default: 'pending' },
  },
  { timestamps: true }
);

actionSchema.index({ owner: 1, customer: 1, createdAt: -1 });

module.exports = mongoose.model('Action', actionSchema);
