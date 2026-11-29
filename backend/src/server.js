require('dotenv').config();
const { createApp } = require('./app');
const { connectDB } = require('./config/db');

const PORT = process.env.PORT || 5001;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/churnguard';

if (!process.env.JWT_SECRET) {
  console.error('FATAL: JWT_SECRET is not set. Copy .env.example to .env and set a real secret.');
  process.exit(1);
}

async function start() {
  try {
    await connectDB(MONGO_URI);
    console.log('MongoDB connected');
  } catch (e) {
    console.error(`MongoDB connection failed (${MONGO_URI}): ${e.message}`);
    process.exit(1);
  }
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`ChurnGuard backend listening on port ${PORT}`);
    console.log(`ML service: ${process.env.ML_SERVICE_URL || 'http://localhost:8000'}`);
  });
}

if (require.main === module) start();

module.exports = { start };
