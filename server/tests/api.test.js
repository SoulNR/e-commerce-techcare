const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/index');

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    console.error(`  [FAIL] ${name}\n         ${err.message}`);
    process.exitCode = 1;
  }
}

(async () => {
  console.log('\n=== TECHCARE Backend Supertest Integration Suite ===\n');

  await test('GET /api/health mengembalikan status 200 ok', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
  });

  await test('POST /api/auth/register menolak password lemah 123456 (400)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Budi Test', email: 'budi.test@techcare.id', password: '123456', role: 'admin' });
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });

  await test('POST /api/auth/register menolak password umum "password" (400)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Budi Test', email: 'budi.test2@techcare.id', password: 'password' });
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });

  await test('GET /api/auth/me tanpa token ditolak (401)', async () => {
    const res = await request(app).get('/api/auth/me');
    assert.equal(res.status, 401);
  });

  await test('GET /api/admin/dashboard tanpa token ditolak (401)', async () => {
    const res = await request(app).get('/api/admin/dashboard');
    assert.equal(res.status, 401);
  });

  await test('GET /api/orders/TC-261117-9102 tanpa autentikasi/kontak tidak membocorkan data', async () => {
    const res = await request(app).get('/api/orders/TC-261117-9102');
    assert.ok([400, 401, 403, 404, 500].includes(res.status));
    assert.equal(res.body.order, undefined);
  });

  await test('GET /api/rute-tidak-ada mengembalikan 404 tanpa stack trace', async () => {
    const res = await request(app).get('/api/rute-tidak-ada');
    assert.equal(res.status, 404);
    assert.equal(res.body.stack, undefined);
  });

  await test('POST /api/orders dengan stok habis (affectedRows=0) mengembalikan 400 dan rollback', async () => {
    const { pool } = require('../src/config/db');
    const origGetConn = pool.getConnection.bind(pool);
    let rolledBack = false;
    pool.getConnection = async () => ({
      beginTransaction: async () => {},
      query: async (sql) => {
        if (sql.includes('SELECT id, name, price, stock')) {
          return [[{ id: 1, name: 'ThinkPad X1', price: 7850000, stock: 1, weight_gram: 1850 }]];
        }
        if (sql.includes('UPDATE products SET stock = stock - ?')) {
          return [{ affectedRows: 0 }];
        }
        return [[]];
      },
      rollback: async () => { rolledBack = true; },
      commit: async () => {},
      release: () => {}
    });
    try {
      const res = await request(app)
        .post('/api/orders')
        .send({
          customer_name: 'Budi',
          customer_email: 'budi@techcare.id',
          customer_phone: '081234567890',
          shipping_address: 'Jl. Sudirman No. 1',
          shipping_city: 'Jakarta',
          items: [{ product_id: 1, quantity: 1 }]
        });
      assert.equal(res.status, 400);
      assert.equal(rolledBack, true);
    } finally {
      pool.getConnection = origGetConn;
    }
  });

  console.log(`\nTotal lulus Supertest: ${passed} pengujian.`);
  if (process.exitCode && process.exitCode !== 0) {
    process.exit(1);
  }
})();
