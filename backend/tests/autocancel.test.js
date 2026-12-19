import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { autoCancelStaleOrders } from '../src/services/orderService.js';
import { newOrder, prisma, resetDb, seedBasics } from './helpers.js';

after(() => prisma.$disconnect());
const ago = (s) => new Date(Date.now() - s * 1000);

describe('13. automatic cancellation after 120 seconds', () => {
  let ctx;
  before(async () => {
    await resetDb();
    ctx = await seedBasics({ riders: ['near'] });
  });

  test('cancels only `placed` orders older than 120s and persists the reason', async () => {
    const stale = await newOrder(ctx.store.id, { createdAt: ago(121) });
    const fresh = await newOrder(ctx.store.id, { createdAt: ago(60) });
    const edge = await newOrder(ctx.store.id, { createdAt: ago(119) });
    const accepted = await newOrder(ctx.store.id, { createdAt: ago(500), status: 'accepted', acceptedAt: ago(400) });
    const assigned = await newOrder(ctx.store.id, { createdAt: ago(500), status: 'rider_assigned', riderId: ctx.riders.near.id, acceptedAt: ago(400) });

    const cancelled = await autoCancelStaleOrders();
    assert.deepEqual(cancelled, [stale.id]);

    const get = (o) => prisma.order.findUnique({ where: { id: o.id } });
    const s = await get(stale);
    assert.equal(s.status, 'cancelled');
    assert.equal(s.cancelReason, 'auto_timeout');
    assert.ok(s.cancelledAt);
    for (const [o, status] of [[fresh, 'placed'], [edge, 'placed'], [accepted, 'accepted'], [assigned, 'rider_assigned']]) assert.equal((await get(o)).status, status);
  });

  test('is idempotent and ignores manually cancelled orders', async () => {
    const manual = await newOrder(ctx.store.id, { createdAt: ago(300), status: 'cancelled', cancelledAt: ago(250), cancelReason: 'admin' });
    assert.deepEqual(await autoCancelStaleOrders(), []);
    const row = await prisma.order.findUnique({ where: { id: manual.id } });
    assert.equal(row.cancelReason, 'admin');
    assert.ok(row.cancelledAt < ago(200)); // untouched
  });

  test('a custom `now` is honoured (time travel)', async () => {
    await prisma.order.deleteMany();
    const o = await newOrder(ctx.store.id);
    assert.deepEqual(await autoCancelStaleOrders(new Date()), []);
    assert.deepEqual(await autoCancelStaleOrders(new Date(Date.now() + 121_000)), [o.id]);
  });
});
