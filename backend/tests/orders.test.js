import { test, before, after, beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import { canTransition, ORDER_STATUSES } from '../src/utils/orderStatus.js';
import { auth, newOrder, orderPayload, prisma, request, resetDb, seedBasics } from './helpers.js';

let ctx, admin;
before(async () => {
  await resetDb();
  ctx = await seedBasics({ riders: ['near'] });
  admin = auth(ctx.admin);
});
after(() => prisma.$disconnect());

describe('order creation validation', () => {
  test('6. valid order is created in `placed` status', async () => {
    const res = await request.post('/api/orders').set(admin).send(orderPayload(ctx.store.id));
    assert.equal(res.status, 201);
    assert.equal(res.body.data.status, 'placed');
    assert.equal(res.body.data.store.name, 'Test Store');
  });

  test('6. invalid input is rejected with 400', async () => {
    const bad = [
      {}, // missing everything
      orderPayload(ctx.store.id, { amount: -10 }),
      orderPayload(ctx.store.id, { amount: 0 }),
      orderPayload(ctx.store.id, { customerLatitude: 91 }),
      orderPayload(ctx.store.id, { customerLongitude: -181 }),
      orderPayload(ctx.store.id, { customerName: '' }),
      orderPayload(ctx.store.id, { amount: '100' }),
      orderPayload(ctx.store.id, { customerLatitude: 'abc' }),
      orderPayload(ctx.store.id, { storeId: undefined }),
    ];
    for (const payload of bad) {
      const res = await request.post('/api/orders').set(admin).send(payload);
      assert.equal(res.status, 400, JSON.stringify(payload));
      assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    }
    const unknownStore = await request.post('/api/orders').set(admin).send(orderPayload(9999));
    assert.equal(unknownStore.status, 400);
  });
});

describe('order status rules', () => {
  beforeEach(() => prisma.order.deleteMany()); // each test starts with an empty order table
  test('lifecycle map only allows single forward steps', () => {
    assert.ok(canTransition('placed', 'accepted'));
    assert.ok(canTransition('accepted', 'rider_assigned'));
    assert.ok(canTransition('rider_assigned', 'picked_up'));
    assert.ok(canTransition('picked_up', 'delivered'));
    for (const [from, to] of [['placed', 'rider_assigned'], ['placed', 'picked_up'], ['placed', 'delivered'], ['accepted', 'picked_up'], ['accepted', 'delivered'], ['rider_assigned', 'delivered'], ['delivered', 'placed'], ['picked_up', 'placed'], ['accepted', 'placed']]) {
      assert.equal(canTransition(from, to), false, `${from} → ${to}`);
    }
    for (const s of ORDER_STATUSES) assert.equal(canTransition('delivered', s), false);
    for (const s of ORDER_STATUSES) assert.equal(canTransition('cancelled', s), false);
  });

  test('7. placed → accepted → rider_assigned happens through accept', async () => {
    const order = await newOrder(ctx.store.id);
    const res = await request.patch(`/api/orders/${order.id}/accept`).set(admin);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, 'rider_assigned');
    assert.equal(res.body.data.riderId, ctx.riders.near.id);
    const row = await prisma.order.findUnique({ where: { id: order.id } });
    assert.ok(row.acceptedAt && row.assignedAt);
  });

  test('8. invalid transitions are rejected: re-accepting, accepting non-placed orders', async () => {
    for (const status of ['rider_assigned', 'picked_up', 'delivered', 'cancelled']) {
      const order = await newOrder(ctx.store.id, { status, riderId: status === 'cancelled' ? null : ctx.riders.near.id });
      const res = await request.patch(`/api/orders/${order.id}/accept`).set(admin);
      assert.equal(res.status, 409, status);
      assert.equal((await prisma.order.findUnique({ where: { id: order.id } })).status, status);
    }
    assert.equal((await request.patch('/api/orders/99999/accept').set(admin)).status, 404);
    assert.equal((await request.patch('/api/orders/abc/accept').set(admin)).status, 400);
  });

  test('9. cancellation only allowed for placed / accepted', async () => {
    const placed = await newOrder(ctx.store.id);
    const ok = await request.patch(`/api/orders/${placed.id}/cancel`).set(admin);
    assert.equal(ok.status, 200);
    assert.equal(ok.body.data.status, 'cancelled');
    assert.ok(ok.body.data.cancelledAt);

    const accepted = await newOrder(ctx.store.id, { status: 'accepted', acceptedAt: new Date() });
    assert.equal((await request.patch(`/api/orders/${accepted.id}/cancel`).set(admin)).status, 200);

    for (const status of ['rider_assigned', 'picked_up', 'delivered', 'cancelled']) {
      const order = await newOrder(ctx.store.id, { status, riderId: status === 'cancelled' ? null : ctx.riders.near.id });
      const res = await request.patch(`/api/orders/${order.id}/cancel`).set(admin);
      assert.equal(res.status, 409, status);
      assert.equal((await prisma.order.findUnique({ where: { id: order.id } })).status, status);
    }
  });

  test('delivered and cancelled orders cannot be modified at all', async () => {
    const delivered = await newOrder(ctx.store.id, { status: 'delivered', riderId: ctx.riders.near.id });
    assert.equal((await request.patch(`/api/orders/${delivered.id}/accept`).set(admin)).body.error.code, 'ORDER_FINAL');
    assert.equal((await request.patch(`/api/orders/${delivered.id}/cancel`).set(admin)).body.error.code, 'ORDER_FINAL');
  });

  test('listing supports status filter and search', async () => {
    await newOrder(ctx.store.id);
    await newOrder(ctx.store.id, { status: 'delivered', riderId: ctx.riders.near.id });
    const byStatus = await request.get('/api/orders?status=delivered').set(admin);
    assert.ok(byStatus.body.data.every((o) => o.status === 'delivered'));
    const search = await request.get('/api/orders?search=Test%20Customer&limit=5').set(admin);
    assert.equal(search.status, 200);
    assert.ok(search.body.meta.total > 0);
    assert.equal((await request.get('/api/orders?status=bogus').set(admin)).status, 400);
  });
});
