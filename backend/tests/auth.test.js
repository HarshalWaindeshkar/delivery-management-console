import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { env } from '../src/config/env.js';
import { auth, newOrder, prisma, PASSWORD, request, resetDb, seedBasics } from './helpers.js';

let ctx;
before(async () => {
  await resetDb();
  ctx = await seedBasics({ riders: ['near', 'mid'] });
});
after(() => prisma.$disconnect());

describe('authentication', () => {
  test('1. admin can log in and receives a JWT', async () => {
    const res = await request.post('/api/auth/login').send({ email: 'admin@test.com', password: PASSWORD });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.user.role, 'ADMIN');
    assert.ok(jwt.verify(res.body.data.token, env.jwtSecret));
    assert.equal(res.body.data.user.password, undefined);
  });

  test('2. rider can log in', async () => {
    const res = await request.post('/api/auth/login').send({ email: 'near@test.com', password: PASSWORD });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.user.role, 'RIDER');
  });

  test('3. invalid credentials are rejected (wrong password, unknown email, bad payload)', async () => {
    assert.equal((await request.post('/api/auth/login').send({ email: 'admin@test.com', password: 'nope' })).status, 401);
    assert.equal((await request.post('/api/auth/login').send({ email: 'ghost@test.com', password: PASSWORD })).status, 401);
    assert.equal((await request.post('/api/auth/login').send({ email: 'not-an-email' })).status, 400);
  });

  test('passwords are stored as bcrypt hashes', async () => {
    const user = await prisma.user.findUnique({ where: { email: 'admin@test.com' } });
    assert.match(user.password, /^\$2[aby]\$/);
    assert.notEqual(user.password, PASSWORD);
  });
});

describe('protected APIs & authorization', () => {
  test('4. every API except login needs a valid token', async () => {
    for (const [method, url] of [['get', '/api/orders'], ['get', '/api/riders/locations'], ['get', '/api/dashboard/stats'], ['get', '/api/auth/me'], ['get', '/api/rider/my-orders']]) {
      assert.equal((await request[method](url)).status, 401, `${method} ${url}`);
    }
    const bad = await request.get('/api/orders').set('Authorization', 'Bearer garbage');
    assert.equal(bad.status, 401);
    assert.equal(bad.body.error.code, 'INVALID_TOKEN');
    const expired = jwt.sign({ sub: ctx.admin.id, role: 'ADMIN' }, env.jwtSecret, { expiresIn: -10 });
    const res = await request.get('/api/orders').set('Authorization', `Bearer ${expired}`);
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'TOKEN_EXPIRED');
  });

  test('5. role-based authorization: riders cannot use admin APIs and vice-versa', async () => {
    const rider = auth(ctx.riders.near);
    const order = await newOrder(ctx.store.id);
    assert.equal((await request.get('/api/orders').set(rider)).status, 403);
    assert.equal((await request.post('/api/orders').set(rider).send({})).status, 403);
    assert.equal((await request.patch(`/api/orders/${order.id}/accept`).set(rider)).status, 403);
    assert.equal((await request.patch(`/api/orders/${order.id}/cancel`).set(rider)).status, 403);
    assert.equal((await request.get('/api/riders').set(rider)).status, 403);
    assert.equal((await request.get('/api/riders/locations').set(rider)).status, 403);
    assert.equal((await request.get('/api/dashboard/stats').set(rider)).status, 403);
    assert.equal((await request.get('/api/rider/my-orders').set(auth(ctx.admin))).status, 403);
    const unchanged = await prisma.order.findUnique({ where: { id: order.id } });
    assert.equal(unchanged.status, 'placed');
  });

  test('16. rider data isolation: riders only see their own orders', async () => {
    const mine = await newOrder(ctx.store.id, { status: 'rider_assigned', riderId: ctx.riders.near.id });
    const theirs = await newOrder(ctx.store.id, { status: 'rider_assigned', riderId: ctx.riders.mid.id });
    const list = await request.get('/api/rider/my-orders').set(auth(ctx.riders.near));
    assert.equal(list.status, 200);
    const ids = list.body.data.map((o) => o.id);
    assert.ok(ids.includes(mine.id));
    assert.ok(!ids.includes(theirs.id));
    assert.equal((await request.get(`/api/orders/${mine.id}`).set(auth(ctx.riders.near))).status, 200);
    assert.equal((await request.get(`/api/orders/${theirs.id}`).set(auth(ctx.riders.near))).status, 403);
    assert.equal((await request.get(`/api/riders/${ctx.riders.mid.id}/orders`).set(auth(ctx.riders.near))).status, 403);
    const profile = await request.get('/api/rider/my-profile').set(auth(ctx.riders.near));
    assert.equal(profile.body.data.id, ctx.riders.near.id);
  });
});
