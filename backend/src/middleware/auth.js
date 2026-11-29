const jwt = require('jsonwebtoken');
const User = require('../models/User');

async function protect(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) {
      const err = new Error('Not authorized, no token');
      err.statusCode = 401;
      throw err;
    }
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      const err = new Error('Not authorized, user not found');
      err.statusCode = 401;
      throw err;
    }
    req.user = user;
    next();
  } catch (e) {
    if (e.name === 'JsonWebTokenError' || e.name === 'TokenExpiredError') {
      e.statusCode = 401;
      e.message = 'Not authorized, token invalid or expired';
    }
    next(e);
  }
}

function adminOnly(req, res, next) {
  if (req.user && req.user.role === 'admin') return next();
  const err = new Error('Forbidden: admin role required');
  err.statusCode = 403;
  return next(err);
}

module.exports = { protect, adminOnly };
