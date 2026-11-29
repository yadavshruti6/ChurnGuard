const http = require('http');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const User = require('../src/models/User');

process.env.JWT_SECRET = 'test-secret-for-jest-only';
process.env.CORS_ORIGIN = 'http://localhost:5173';

let mongo;
let app;
let mlServer;
let ML_URL;

// Tiny stub ML service implementing the spec contract:
// POST /predict -> { churn_probability, risk_level, top_factors }
// POST /predict-batch -> list of the same. GET /health -> {status:'ok'}
function startStubMl() {
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      res.setHeader('Content-Type', 'application/json');
      if (req.url === '/health') return res.end(JSON.stringify({ status: 'ok' }));
      const score = (f) => {
        // Deterministic, feature-driven stub (NOT the real model): month-to-month
        // + high charges + low tenure => high risk. Used only in tests.
        let p = 0.1;
        if (f.Contract === 'Month-to-month') p += 0.35;
        if (f.MonthlyCharges >= 70) p += 0.25;
        if (f.tenure <= 6) p += 0.2;
        if (f.TechSupport === 'No') p += 0.1;
        return Math.min(0.97, p);
      };
      const toPred = (f) => {
        const p = score(f);
        return {
          churn_probability: p,
          risk_level: p >= 0.7 ? 'high' : p >= 0.4 ? 'medium' : 'low',
          top_factors: [
            { feature: 'Contract', contribution: 0.35, value: f.Contract },
            { feature: 'MonthlyCharges', contribution: 0.25, value: f.MonthlyCharges },
          ],
        };
      };
      if (req.method === 'POST' && req.url === '/predict') {
        return res.end(JSON.stringify(toPred(JSON.parse(body || '{}'))));
      }
      if (req.method === 'POST' && req.url === '/predict-batch') {
        // Real ML contract (FastAPI BatchRequest): {"customers": [...]},
        // response {"predictions": [...]} — NOT a bare array.
        const parsed = JSON.parse(body || '{}');
        const list = Array.isArray(parsed) ? parsed : (parsed.customers || []);
        return res.end(JSON.stringify({ predictions: list.map(toPred) }));
      }
      res.statusCode = 404;
      return res.end(JSON.stringify({ detail: 'not found' }));
    });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, url: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

const validCustomer = (over = {}) => ({
  name: 'Test Customer', email: 'test.customer@example.com', company: 'Acme',
  gender: 'Female', SeniorCitizen: 0, Partner: 'No', Dependents: 'No', tenure: 2,
  PhoneService: 'Yes', MultipleLines: 'No', InternetService: 'Fiber optic',
  OnlineSecurity: 'No', OnlineBackup: 'No', DeviceProtection: 'No', TechSupport: 'No',
  StreamingTV: 'No', StreamingMovies: 'No', Contract: 'Month-to-month',
  PaperlessBilling: 'Yes', PaymentMethod: 'Electronic check',
  MonthlyCharges: 89.5, TotalCharges: 179, ...over,
});

let adminToken; let userToken; let adminId;
async function register(email, password, role) {
  const res = await request(app).post('/api/auth/register')
    .send({ name: 'Tester', email, password, company: 'Acme', ...(role ? { role } : {}) });
  return res;
}

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const stub = await startStubMl();
  mlServer = stub.server;
  ML_URL = stub.url;
  process.env.ML_SERVICE_URL = ML_URL;
  const { createApp } = require('../src/app');
  app = createApp();
  // Admin is created directly in the DB: register() no longer accepts a role
  // (self-assigning admin was a privilege-escalation hole — see routes/auth.js).
  await User.create({ name: 'Admin', email: 'admin@test.dev', password: 'password123', company: 'Acme', role: 'admin' });
  const adminLogin = await request(app).post('/api/auth/login').send({ email: 'admin@test.dev', password: 'password123' });
  adminToken = adminLogin.body.token; adminId = adminLogin.body.user.id;
  const user = await register('user@test.dev', 'password123');
  userToken = user.body.token;
}, 120000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
  if (mlServer) mlServer.close();
});

describe('health', () => {
  test('GET /api/health reports ok, db connected, ml ok (stub ML up)', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.db).toBe('connected');
    expect(res.body.ml).toBe('ok');
  });
});

describe('auth', () => {
  test('register validates: short password rejected', async () => {
    const res = await request(app).post('/api/auth/register')
      .send({ name: 'X', email: 'short@test.dev', password: '123', company: 'Acme' });
    expect(res.status).toBe(400);
  });
  test('register duplicate email rejected', async () => {
    const res = await register('user@test.dev', 'password123');
    expect(res.status).toBe(400);
  });
  test('register ignores a client-supplied role: no self-made admins', async () => {
    const res = await request(app).post('/api/auth/register')
      .send({ name: 'Sneaky', email: 'sneaky@test.dev', password: 'password123', company: 'Acme', role: 'admin' });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('user');
  });
  test('mass assignment is blocked: client cannot set owner / riskLevel / churnProbability', async () => {
    const res = await request(app).post('/api/customers').set('Authorization', `Bearer ${userToken}`)
      .send(validCustomer({ email: 'mass@test.dev', owner: adminId, riskLevel: 'low', churnProbability: 0.01 }));
    expect(res.status).toBe(201);
    expect(res.body.data.riskLevel).toBe('unscored');
    expect(res.body.data.churnProbability).toBeNull();
    expect(String(res.body.data.owner)).not.toBe(String(adminId));
  });
  test('login succeeds with correct credentials', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'user@test.dev', password: 'password123' });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
  });
  test('login fails with wrong password', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'user@test.dev', password: 'wrongpass' });
    expect(res.status).toBe(401);
  });
  test('GET /api/auth/me returns the logged-in user', async () => {
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('user@test.dev');
  });
  test('protected route without token returns 401', async () => {
    const res = await request(app).get('/api/customers');
    expect(res.status).toBe(401);
  });
});

describe('customers', () => {
  let customerId;
  test('create customer with valid data', async () => {
    const res = await request(app).post('/api/customers').set('Authorization', `Bearer ${userToken}`).send(validCustomer());
    expect(res.status).toBe(201);
    expect(res.body.data.monthlyRevenue).toBe(89.5);
    expect(res.body.data.riskLevel).toBe('unscored');
    customerId = res.body.data._id;
  });
  test('create customer validation fails on bad Contract / missing fields', async () => {
    const res = await request(app).post('/api/customers').set('Authorization', `Bearer ${userToken}`)
      .send(validCustomer({ email: 'bad2@example.com', Contract: 'Weekly' }));
    expect(res.status).toBe(400);
    const res2 = await request(app).post('/api/customers').set('Authorization', `Bearer ${userToken}`)
      .send({ name: 'Nope' });
    expect(res2.status).toBe(400);
  });
  test('list customers with pagination + search + risk filter', async () => {
    const res = await request(app).get('/api/customers?page=1&limit=10&search=Test&risk=unscored')
      .set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBeGreaterThanOrEqual(1);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });
  test('get customer includes latestPrediction (null before scoring)', async () => {
    const res = await request(app).get(`/api/customers/${customerId}`).set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.latestPrediction).toBeNull();
  });
  test('update customer', async () => {
    const res = await request(app).put(`/api/customers/${customerId}`).set('Authorization', `Bearer ${userToken}`)
      .send({ tenure: 12 });
    expect(res.status).toBe(200);
    expect(res.body.data.tenure).toBe(12);
  });
  test('predict single customer via stub ML stores prediction + updates risk', async () => {
    const res = await request(app).post(`/api/customers/${customerId}/predict`).set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.prediction.churnProbability).toBeGreaterThanOrEqual(0);
    expect(res.body.data.prediction.churnProbability).toBeLessThanOrEqual(1);
    expect(['low', 'medium', 'high']).toContain(res.body.data.prediction.riskLevel);
    expect(res.body.data.customer.riskLevel).toBe(res.body.data.prediction.riskLevel);
  });
  test('retention actions: suggested playbook + create + mark done', async () => {
    const sug = await request(app).get(`/api/customers/${customerId}/actions`).set('Authorization', `Bearer ${userToken}`);
    expect(sug.status).toBe(200);
    expect(sug.body.data.suggested.length).toBeGreaterThan(0);
    const created = await request(app).post(`/api/customers/${customerId}/actions`).set('Authorization', `Bearer ${userToken}`)
      .send({ title: 'Call the customer' });
    expect(created.status).toBe(201);
    const patched = await request(app).patch(`/api/actions/${created.body.data._id}`).set('Authorization', `Bearer ${userToken}`)
      .send({ status: 'done' });
    expect(patched.status).toBe(200);
    expect(patched.body.data.status).toBe('done');
  });
  test('delete is admin-only: user gets 403', async () => {
    const res = await request(app).delete(`/api/customers/${customerId}`).set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(403);
  });
  test('dashboard reflects real data', async () => {
    const res = await request(app).get('/api/dashboard').set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.totalCustomers).toBeGreaterThanOrEqual(1);
    expect(res.body.data.riskDistribution).toBeDefined();
    expect(res.body.data.churnByContract).toBeDefined();
  });
  test('predictions history is paginated and contains the stored prediction', async () => {
    const res = await request(app).get('/api/predictions').set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBeGreaterThanOrEqual(1);
  });
  test('admin can delete a customer', async () => {
    // create one under admin, then delete it as admin
    const c = await request(app).post('/api/customers').set('Authorization', `Bearer ${adminToken}`)
      .send(validCustomer({ email: 'del.me@example.com', name: 'Delete Me' }));
    expect(c.status).toBe(201);
    const del = await request(app).delete(`/api/customers/${c.body.data._id}`).set('Authorization', `Bearer ${adminToken}`);
    expect(del.status).toBe(200);
    const gone = await request(app).get(`/api/customers/${c.body.data._id}`).set('Authorization', `Bearer ${adminToken}`);
    expect(gone.status).toBe(404);
  });
});

describe('upload', () => {
  test('sample CSV returns 5 real telco rows with feature headers', async () => {
    const res = await request(app).get('/api/upload/sample').set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(res.text).toContain('MonthlyCharges');
    expect(res.text.split('\n').filter(Boolean).length).toBe(6); // header + 5 rows
  });
  test('upload valid CSV imports + auto-predicts; bad rows reported per-row', async () => {
    const csv = [
      'name,email,company,gender,SeniorCitizen,Partner,Dependents,tenure,PhoneService,MultipleLines,InternetService,OnlineSecurity,OnlineBackup,DeviceProtection,TechSupport,StreamingTV,StreamingMovies,Contract,PaperlessBilling,PaymentMethod,MonthlyCharges,TotalCharges',
      'Upload One,upload.one@example.com,Acme,Female,0,No,No,5,Yes,No,DSL,No,No,No,No,No,No,Month-to-month,Yes,Electronic check,45.0,225',
      'Bad Row,,,,,,,,,,,,,,,,,,,,,',
      'Upload Two,upload.two@example.com,Acme,Male,1,Yes,No,24,Yes,Yes,Fiber optic,Yes,Yes,Yes,Yes,Yes,Yes,Two year,No,Credit card (automatic),99.9,2397.6',
    ].join('\n');
    const res = await request(app).post('/api/upload').set('Authorization', `Bearer ${userToken}`)
      .attach('file', Buffer.from(csv), 'customers.csv');
    expect(res.status).toBe(201);
    expect(res.body.data.imported).toBe(2);
    expect(res.body.data.predicted).toBe(2);
    expect(res.body.data.errors.length).toBe(1);
    expect(res.body.data.errors[0].row).toBe(3);
  });
  test('upload without a file is rejected', async () => {
    const res = await request(app).post('/api/upload').set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(400);
  });
  test('batch predict endpoint scores unscored customers', async () => {
    // create an unscored customer, then batch-predict
    const c = await request(app).post('/api/customers').set('Authorization', `Bearer ${userToken}`)
      .send(validCustomer({ email: 'batch.one@example.com', name: 'Batch One' }));
    expect(c.status).toBe(201);
    const res = await request(app).post('/api/predictions/batch').set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.predicted).toBeGreaterThanOrEqual(1);
  });
});

describe('predict with ML down', () => {
  test('single predict returns 503 (not a fake score) when ML is unreachable', async () => {
    process.env.ML_SERVICE_URL = 'http://127.0.0.1:9'; // nothing listening
    const c = await request(app).post('/api/customers').set('Authorization', `Bearer ${userToken}`)
      .send(validCustomer({ email: 'mldown@example.com', name: 'ML Down' }));
    expect(c.status).toBe(201);
    const res = await request(app).post(`/api/customers/${c.body.data._id}/predict`).set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(503);
    process.env.ML_SERVICE_URL = ML_URL; // restore stub for any later use
  });
});
