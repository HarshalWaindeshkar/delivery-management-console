import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';
import { ORDER_STATUSES } from '../utils/orderStatus.js';
import { orderInclude, toOrderDto } from '../utils/serializers.js';
import { emitOrderUpdated } from '../realtime/socket.js';
import { assignOrder, lockAssignments } from './assignmentService.js';
import { transitionOrder } from './orderTransitions.js';

/** Re-reads an order and pushes it to connected clients. */
export async function publishOrder(id) {
  const order = await prisma.order.findUnique({ where: { id }, include: orderInclude });
  if (!order) return null;
  const dto = toOrderDto(order);
  emitOrderUpdated(dto);
  return dto;
}

export async function getOrderOrThrow(id) {
  const order = await prisma.order.findUnique({ where: { id }, include: orderInclude });
  if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', `Order #${id} not found`);
  return toOrderDto(order);
}

export async function createOrder(input) {
  const store = await prisma.store.findUnique({ where: { id: input.storeId } });
  if (!store) throw new AppError(400, 'STORE_NOT_FOUND', 'Selected store does not exist');
  const order = await prisma.order.create({
    data: {
      customerName: input.customerName,
      storeId: input.storeId,
      customerLatitude: input.customerLatitude,
      customerLongitude: input.customerLongitude,
      amount: input.amount,
      status: 'placed',
    },
  });
  return publishOrder(order.id);
}

export async function listOrders({ status, search, page, limit }) {
  const where = {};
  if (status) where.status = status;
  if (search) {
    const or = [
      { customerName: { contains: search, mode: 'insensitive' } },
      { store: { name: { contains: search, mode: 'insensitive' } } },
      { rider: { name: { contains: search, mode: 'insensitive' } } },
    ];
    const asId = Number(search.replace('#', ''));
    if (Number.isInteger(asId) && asId > 0 && asId < 2147483647) or.push({ id: asId });
    where.OR = or;
  }
  const [total, rows] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      include: orderInclude,
      orderBy: { id: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);
  return { orders: rows.map(toOrderDto), meta: { total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) } };
}

/** Orders grouped by status for the live board: counts + the latest orders in each column. */
export async function orderBoard(perColumn = 10) {
  const columns = await Promise.all(
    ORDER_STATUSES.map(async (status) => {
      const [count, rows] = await Promise.all([
        prisma.order.count({ where: { status } }),
        prisma.order.findMany({ where: { status }, include: orderInclude, orderBy: { id: 'desc' }, take: perColumn }),
      ]);
      return [status, { count, orders: rows.map(toOrderDto) }];
    })
  );
  return Object.fromEntries(columns);
}

/**
 * Admin accepts an order → backend immediately auto-assigns the nearest free rider.
 * Everything happens in ONE transaction under the assignment lock.
 * If nobody is free the order stays `accepted` (a valid state); the dispatcher job
 * keeps retrying and assigns it as soon as a rider has capacity.
 */
export async function acceptOrder(id) {
  const result = await prisma.$transaction(
    async (tx) => {
      await lockAssignments(tx);
      const order = await tx.order.findUnique({ where: { id }, include: { store: true } });
      if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', `Order #${id} not found`);
      const accepted = await transitionOrder(tx, order, 'accepted', { acceptedAt: new Date() });
      const assignment = await assignOrder(tx, accepted);
      return { assignment };
    },
    { timeout: 15000 }
  );

  const order = await publishOrder(id);
  if (!result.assignment) {
    throw new AppError(
      409,
      'NO_RIDER_AVAILABLE',
      'Order accepted, but no rider is free right now (all riders have 2 active orders). It will be assigned automatically as soon as one is free.',
      { order }
    );
  }
  return { order, assignment: result.assignment };
}

export async function cancelOrder(id, reason = 'admin') {
  await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id } });
    if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', `Order #${id} not found`);
    await transitionOrder(tx, order, 'cancelled', { cancelledAt: new Date(), cancelReason: reason });
  });
  return publishOrder(id);
}

/** Background: cancel every order that has been `placed` for longer than AUTO_CANCEL_SECONDS. */
export async function autoCancelStaleOrders(now = new Date()) {
  const cutoff = new Date(now.getTime() - env.autoCancelSeconds * 1000);
  const stale = await prisma.order.findMany({ where: { status: 'placed', createdAt: { lt: cutoff } }, select: { id: true } });
  const cancelled = [];
  for (const { id } of stale) {
    try {
      await prisma.$transaction(async (tx) => {
        const order = await tx.order.findUnique({ where: { id } });
        // Re-check inside the transaction: it may have been accepted/cancelled meanwhile.
        if (!order || order.status !== 'placed') return;
        await transitionOrder(tx, order, 'cancelled', { cancelledAt: now, cancelReason: 'auto_timeout' });
        cancelled.push(id);
      });
      if (cancelled.includes(id)) await publishOrder(id);
    } catch (err) {
      if (err.code !== 'STATE_CONFLICT') throw err; // someone else got there first – fine
    }
  }
  return cancelled;
}

/** Background: give accepted-but-unassigned orders a rider as soon as one has capacity. */
export async function dispatchPendingOrders() {
  const pending = await prisma.order.findMany({
    where: { status: 'accepted', riderId: null },
    orderBy: [{ acceptedAt: 'asc' }, { id: 'asc' }],
    select: { id: true },
  });
  const assigned = [];
  for (const { id } of pending) {
    const done = await prisma.$transaction(async (tx) => {
      await lockAssignments(tx);
      const order = await tx.order.findUnique({ where: { id }, include: { store: true } });
      if (!order || order.status !== 'accepted' || order.riderId) return false;
      return Boolean(await assignOrder(tx, order));
    });
    if (!done) break; // capacity is global: if the oldest order can't be placed, none can
    await publishOrder(id);
    assigned.push(id);
  }
  return assigned;
}
