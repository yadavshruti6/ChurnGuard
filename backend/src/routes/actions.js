const express = require('express');
const { body } = require('express-validator');
const Action = require('../models/Action');
const { validate } = require('../middleware/validate');

const router = express.Router();

// PATCH /api/actions/:id — mark done / update status
router.patch(
  '/:id',
  [
    body('status').optional().isIn(['pending', 'done']).withMessage('status must be pending or done'),
    body('title').optional().trim().isLength({ min: 1, max: 300 }),
    body('description').optional().isString().trim().isLength({ max: 1000 }),
  ],
  validate,
  async (req, res, next) => {
    try {
      const action = await Action.findOneAndUpdate(
        { _id: req.params.id, owner: req.user._id },
        req.body,
        { new: true, runValidators: true }
      );
      if (!action) { const e = new Error('Action not found'); e.statusCode = 404; throw e; }
      res.json({ success: true, data: action });
    } catch (e) { next(e); }
  }
);

// GET /api/actions — all actions for this user (paginated)
router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const filter = { owner: req.user._id };
    if (req.query.status && ['pending', 'done'].includes(req.query.status)) filter.status = req.query.status;
    if (req.query.customer) filter.customer = req.query.customer;
    const [total, actions] = await Promise.all([
      Action.countDocuments(filter),
      Action.find(filter).populate('customer', 'name email').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    ]);
    res.json({ success: true, data: actions, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (e) { next(e); }
});

module.exports = router;
