const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const mongoose = require('mongoose');
const { checkMlHealth } = require('./utils/mlClient');
const { protect } = require('./middleware/auth');
const { errorHandler, notFound } = require('./middleware/errorHandler');

const authRoutes = require('./routes/auth');
const customerRoutes = require('./routes/customers');
const predictionRoutes = require('./routes/predictions');
const dashboardRoutes = require('./routes/dashboard');
const uploadRoutes = require('./routes/upload');
const actionRoutes = require('./routes/actions');

function createApp() {
  const app = express();
  app.use(helmet());
  app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:5173', credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));

  // GET /api/health — actually pings the ML service + checks the DB.
  app.get('/api/health', async (req, res) => {
    const db = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
    const mlOk = await checkMlHealth();
    res.json({ status: 'ok', db, ml: mlOk ? 'ok' : 'down' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/customers', protect, customerRoutes);
  app.use('/api/predictions', protect, predictionRoutes);
  app.use('/api/dashboard', protect, dashboardRoutes);
  app.use('/api/upload', protect, uploadRoutes);
  app.use('/api/actions', protect, actionRoutes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
