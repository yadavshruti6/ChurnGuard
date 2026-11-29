const express = require('express');
const rateLimit = require('express-rate-limit');
const jwt = require('jsonwebtoken');
const { body } = require('express-validator');
const User = require('../models/User');
const { validate } = require('../middleware/validate');
const { protect } = require('../middleware/auth');

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many login attempts, try again in 15 minutes' },
});

function signToken(user) {
  return jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

function publicUser(u) {
  return { id: u._id, name: u.name, email: u.email, company: u.company, role: u.role, createdAt: u.createdAt };
}

router.post(
  '/register',
  [
    body('name').trim().notEmpty().withMessage('name is required').isLength({ max: 100 }),
    body('email').isEmail().withMessage('a valid email is required').normalizeEmail(),
    body('password').isLength({ min: 8 }).withMessage('password must be at least 8 characters'),
    body('company').trim().notEmpty().withMessage('company is required').isLength({ max: 120 }),
    // NOTE: `role` is deliberately NOT accepted from the client. Previously
    // register accepted role=admin from the request body, so anyone could
    // self-register as an admin (privilege escalation). New accounts are
    // always `user`; admins are created directly in the DB / seed script.
  ],
  validate,
  async (req, res, next) => {
    try {
      const { name, email, password, company } = req.body;
      const existing = await User.findOne({ email });
      if (existing) {
        const err = new Error('An account with this email already exists');
        err.statusCode = 400;
        throw err;
      }
      const user = await User.create({ name, email, password, company, role: 'user' });
      res.status(201).json({ success: true, token: signToken(user), user: publicUser(user) });
    } catch (e) { next(e); }
  }
);

router.post(
  '/login',
  loginLimiter,
  [
    body('email').isEmail().withMessage('a valid email is required').normalizeEmail(),
    body('password').notEmpty().withMessage('password is required'),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { email, password } = req.body;
      const user = await User.findOne({ email }).select('+password');
      if (!user || !(await user.matchPassword(password))) {
        const err = new Error('Invalid email or password');
        err.statusCode = 401;
        throw err;
      }
      res.json({ success: true, token: signToken(user), user: publicUser(user) });
    } catch (e) { next(e); }
  }
);

router.get('/me', protect, (req, res) => {
  res.json({ success: true, user: publicUser(req.user) });
});

module.exports = router;
