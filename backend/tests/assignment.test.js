import { test, before, after, beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import { dispatchPendingOrders } from '../src/services/orderService.js';
import { runMovementTick } from '../src/services/movementService.js';
import { auth, newOrder, prisma, request, resetDb, seedBasics } from './helpers.js';

after(() => prisma.$disconnect());
const accept = (admin, id) => request.patch(`/api/orders/${id}/accept`).set(admin);

describe('nearest-rider assignment', () => {
  let ctx, admin;
  before(async () => {
    await resetDb();
    ctx = await seedBasics(); // near, mid, far
    admin = auth(ctx.admin);
  });

  test('10. picks the nearest rider (Haversine distance to the store)', async () => {
    const order = await newOrder(ctx.store.id);
    const res = await accept(admin, order.id);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.riderId, ctx.riders.near.id);
    assert.ok(res.body.assignment.distanceKm < 0.3);
  });

  test('10. skips a nearer rider that is at capacity and takes the next nearest', async () => {
    // `near` already has 1 order from the previous test → give them a 2nd directly, then accept a new one
    await newOrder(ctx.store.id, { status: 'rider_assigned', riderId: ctx.riders.near.id, assignedAt: new Date() });
    const order = await newOrder(ctx.store.id);
    const res = await accept(admin, order.id);
    assert.equal(res.body.data.riderId, ctx.riders.mid.id);
  });
});

describe('two active orders per rider', () => {
  let ctx, admin;
  beforeEach(async () => {
    await resetDb();
    ctx = await seedBasics({ riders: ['near'] }); // a single rider makes the limit observable
    admin = auth(ctx.admin);
  });

  test('11/12. third order cannot be assigned: meaningful 409, order stays `accepted`', async () => {
    const [a, b, c] = [await newOrder(ctx.store.id), await newOrder(ctx.store.id), await newOrder(ctx.store.id)];
    assert.equal((await accept(admin, a.id)).status, 200);
    assert.equal((await accept(admin, b.id)).status, 200);
    const third = await accept(admin, c.id);
    assert.equal(third.status, 409);
    assert.equal(third.body.error.code, 'NO_RIDER_AVAILABLE');
    assert.match(third.body.error.message, /no rider/i);
    const row = await prisma.order.findUnique({ where: { id: c.id } });
    assert.equal(row.status, 'accepted'); // valid state preserved
    assert.equal(row.riderId, null);
    assert.equal(await prisma.order.count({ where: { riderId: ctx.riders.near.id, status: { in: ['rider_assigned', 'picked_up'] } } }), 2);
  });

  test('queued order is assigned automatically once the rider frees up', async () => {
    const orders = [await newOrder(ctx.store.id), await newOrder(ctx.store.id), await newOrder(ctx.store.id)];
    for (const o of orders) await accept(admin, o.id);
    assert.deepEqual(await dispatchPendingOrders(), []); // still full
    await prisma.order.update({ where: { id: orders[0].id }, data: { status: 'delivered', deliveredAt: new Date() } });
    assert.deepEqual(await dispatchPendingOrders(), [orders[2].id]);
    assert.equal((await prisma.order.findUnique({ where: { id: orders[2].id } })).status, 'rider_assigned');
  });

  test('11. concurrent accepts can never exceed 2 active orders for a rider', async () => {
    const orders = await Promise.all(Array.from({ length: 6 }, () => newOrder(ctx.store.id)));
    const results = await Promise.all(orders.map((o) => accept(admin, o.id)));
    const ok = results.filter((r) => r.status === 200).length;
    const full = results.filter((r) => r.status === 409 && r.body.error.code === 'NO_RIDER_AVAILABLE').length;
    assert.equal(ok, 2);
    assert.equal(full, 4);
    assert.equal(await prisma.order.count({ where: { riderId: ctx.riders.near.id, status: 'rider_assigned' } }), 2);
  });

  test('database trigger blocks a 3rd active order even when the app layer is bypassed', async () => {
    await newOrder(ctx.store.id, { status: 'rider_assigned', riderId: ctx.riders.near.id });
    await newOrder(ctx.store.id, { status: 'picked_up', riderId: ctx.riders.near.id });
    await assert.rejects(newOrder(ctx.store.id, { status: 'rider_assigned', riderId: ctx.riders.near.id }), /RIDER_LIMIT_EXCEEDED|check_violation|Raw query failed|constraint/i);
  });

  test('12. accepting with no riders at all keeps the order accepted', async () => {
    await prisma.riderLocation.deleteMany();
    const order = await newOrder(ctx.store.id);
    const res = await accept(admin, order.id);
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'NO_RIDER_AVAILABLE');
    assert.equal((await prisma.order.findUnique({ where: { id: order.id } })).status, 'accepted');
  });
});

describe('server-side movement (picked_up → delivered)', () => {
  let ctx, admin;
  beforeEach(async () => {
    await resetDb();
    ctx = await seedBasics({ riders: ['mid'] });
    admin = auth(ctx.admin);
  });
  const riderPos = () => prisma.riderLocation.findUnique({ where: { riderId: ctx.riders.mid.id } });

  test('rider moves in small steps and status only changes on arrival', async () => {
    const order = await newOrder(ctx.store.id, { customerLatitude: 21.17, customerLongitude: 79.1 });
    await accept(admin, order.id);
    const start = await riderPos();
    const t1 = await runMovementTick({ speedMps: 100, intervalMs: 1000 }); // 100 m step; store is ~1.6 km away
    const p1 = await riderPos();
    assert.equal(t1.moved, 1);
    assert.notDeepEqual([p1.latitude, p1.longitude], [start.latitude, start.longitude]);
    assert.equal((await prisma.order.findUnique({ where: { id: order.id } })).status, 'rider_assigned');
  });

  test('14/15. rider reaches the store → picked_up, then the customer → delivered', async () => {
    const order = await newOrder(ctx.store.id, { customerLatitude: 21.17, customerLongitude: 79.1 });
    await accept(admin, order.id);

    const fast = { speedMps: 1e9, intervalMs: 1000 }; // large step = arrives within the tick
    const first = await runMovementTick(fast);
    assert.deepEqual(first.pickedUp, [order.id]);
    let row = await prisma.order.findUnique({ where: { id: order.id } });
    assert.equal(row.status, 'picked_up');
    assert.ok(row.pickedUpAt);
    const atStore = await riderPos();
    assert.deepEqual([atStore.latitude, atStore.longitude], [21.14, 79.08]);

    const second = await runMovementTick(fast);
    assert.deepEqual(second.delivered, [order.id]);
    row = await prisma.order.findUnique({ where: { id: order.id } });
    assert.equal(row.status, 'delivered');
    assert.ok(row.deliveredAt >= row.pickedUpAt);
    const atCustomer = await riderPos();
    assert.deepEqual([atCustomer.latitude, atCustomer.longitude], [21.17, 79.1]);

    assert.deepEqual(await runMovementTick(fast), { moved: 0, pickedUp: [], delivered: [] }); // nothing left to do
  });

  test('a rider with two orders serves them one after the other', async () => {
    const a = await newOrder(ctx.store.id, { customerLatitude: 21.16, customerLongitude: 79.09 });
    const b = await newOrder(ctx.store.id, { customerLatitude: 21.12, customerLongitude: 79.07 });
    await accept(admin, a.id);
    await accept(admin, b.id);
    const fast = { speedMps: 1e9, intervalMs: 1000 };
    await runMovementTick(fast); // a picked up, b untouched
    assert.equal((await prisma.order.findUnique({ where: { id: a.id } })).status, 'picked_up');
    assert.equal((await prisma.order.findUnique({ where: { id: b.id } })).status, 'rider_assigned');
    await runMovementTick(fast); // a delivered
    assert.equal((await prisma.order.findUnique({ where: { id: a.id } })).status, 'delivered');
    assert.equal((await prisma.order.findUnique({ where: { id: b.id } })).status, 'rider_assigned');
    await runMovementTick(fast);
    await runMovementTick(fast);
    assert.equal((await prisma.order.findUnique({ where: { id: b.id } })).status, 'delivered');
  });
});
