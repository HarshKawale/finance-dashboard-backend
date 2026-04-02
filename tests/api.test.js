const request = require('supertest');
const db = require('../src/models/db');
const app = require('../src/index');

let adminToken, analystToken, viewerToken;
let analystRecordId;

beforeAll(async () => {
  // DB is in :memory: since NODE_ENV === 'test'
  db.prepare('DELETE FROM financial_records').run();
  db.prepare('DELETE FROM users').run();

  // Create initial users for test
  await request(app).post('/auth/register').send({
    name: 'Admin Test', email: 'admin@test.com', password: 'password123', role: 'admin'
  });
  await request(app).post('/auth/register').send({
    name: 'Analyst Test', email: 'analyst@test.com', password: 'password123', role: 'analyst'
  });
  await request(app).post('/auth/register').send({
    name: 'Viewer Test', email: 'viewer@test.com', password: 'password123', role: 'viewer'
  });

  const resAdmin = await request(app).post('/auth/login').send({ email: 'admin@test.com', password: 'password123' });
  adminToken = resAdmin.body.token;

  const resAnalyst = await request(app).post('/auth/login').send({ email: 'analyst@test.com', password: 'password123' });
  analystToken = resAnalyst.body.token;

  const resViewer = await request(app).post('/auth/login').send({ email: 'viewer@test.com', password: 'password123' });
  viewerToken = resViewer.body.token;
});

describe('Auth Endpoints', () => {
  it('should reject duplicate email', async () => {
    const res = await request(app).post('/auth/register').send({
      name: 'Duplicate', email: 'admin@test.com', password: 'password123'
    });
    expect(res.statusCode).toBe(409); // From sqlite constraint
  });

  it('should reject weak password', async () => {
    const res = await request(app).post('/auth/register').send({
      name: 'Weak', email: 'weak@test.com', password: '123'
    });
    expect(res.statusCode).toBe(400); // Zod error
  });
});

describe('Records Endpoints', () => {
  it('viewer cannot create a record', async () => {
    const res = await request(app).post('/records')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ amount: 100, type: 'income', category: 'Salary', date: '2023-10-01' });
    expect(res.statusCode).toBe(403);
  });

  it('analyst can create a record', async () => {
    const res = await request(app).post('/records')
      .set('Authorization', `Bearer ${analystToken}`)
      .send({ amount: 100, type: 'income', category: 'Salary', date: '2023-10-01' });
    expect(res.statusCode).toBe(201);
    expect(res.body.record.amount).toBe(100);
    analystRecordId = res.body.record.id;
  });

  it('viewer can read records', async () => {
    const res = await request(app).get('/records')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.records.length).toBeGreaterThan(0);
  });

  it('unauthenticated blocked', async () => {
    const res = await request(app).get('/records');
    expect(res.statusCode).toBe(401);
  });

  it('validates amount to be positive', async () => {
    const res = await request(app).post('/records')
      .set('Authorization', `Bearer ${analystToken}`)
      .send({ amount: -50, type: 'income', category: 'Salary', date: '2023-10-01' });
    expect(res.statusCode).toBe(400);
  });

  it('soft deletes record', async () => {
    const res = await request(app).delete(`/records/${analystRecordId}`)
      .set('Authorization', `Bearer ${analystToken}`);
    expect(res.statusCode).toBe(204);

    const getRes = await request(app).get(`/records/${analystRecordId}`)
      .set('Authorization', `Bearer ${analystToken}`);
    expect(getRes.statusCode).toBe(404); // Hidden from GET due to deleted_at IS NOT NULL
  });
});

describe('Dashboard Endpoints', () => {
  it('summary returns correct fields', async () => {
    const res = await request(app).get('/dashboard/summary')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('total_income');
    expect(res.body).toHaveProperty('total_expenses');
    expect(res.body).toHaveProperty('net_balance');
    expect(res.body).toHaveProperty('record_count');
  });

  it('trends blocked for viewer', async () => {
    const res = await request(app).get('/dashboard/trends')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(res.statusCode).toBe(403);
  });

  it('recent respects the limit', async () => {
    const res = await request(app).get('/dashboard/recent?limit=1')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.records.length).toBeLessThanOrEqual(1);
  });
});

describe('Users Endpoints', () => {
  it('viewer cannot list users', async () => {
    const res = await request(app).get('/users')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(res.statusCode).toBe(403);
  });

  it('admin can list users', async () => {
    const res = await request(app).get('/users')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.users.length).toBeGreaterThanOrEqual(3);
  });

  it('admin can update roles', async () => {
    // Find viewer id
    const resUsers = await request(app).get('/users').set('Authorization', `Bearer ${adminToken}`);
    const viewerUser = resUsers.body.users.find(u => u.email === 'viewer@test.com');
    
    const res = await request(app).patch(`/users/${viewerUser.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'analyst' });
    
    expect(res.statusCode).toBe(200);
  });
});
