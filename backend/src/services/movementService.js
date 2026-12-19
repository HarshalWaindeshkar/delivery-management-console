import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { stepToward } from '../utils/geo.js';
import { ACTIVE_STATUSES } from '../utils/orderStatus.js';
import { emitRiderLocations } from '../realtime/socket.js';
import { transitionOrder } from './orderTransitions.js';
import { publishOrder } from './orderService.js';

/**
 * Server-side rider simulation – one call = one "tick" (default every second).
 *
 * Delivery strategy for riders carrying 2 orders (sequential, one task at a time):
 *   1. an order already picked up is finished first (the food is in the bag),
 *   2. otherwise the oldest assigned order is served first (FIFO by assignedAt).
 * For the current order the rider heads to the STORE (status rider_assigned) and, on
 * arrival, the order becomes picked_up; then to the CUSTOMER and, on arrival, delivered.
 * Only after that does the rider start on their second order, so two orders never
 * compete for the same rider's position.
 */
export async function runMovementTick({ speedMps = env.riderSpeedMps, intervalMs = env.movementIntervalMs } = {}) {
  const stepMeters = (speedMps * intervalMs) / 1000;

  const orders = await prisma.order.findMany({
    where: { status: { in: ACTIVE_STATUSES }, riderId: { not: null } },
    include: { store: true },
    orderBy: [{ assignedAt: 'asc' }, { id: 'asc' }],
  });

  const currentByRider = new Map();
  for (const order of orders) {
    const current = currentByRider.get(order.riderId);
    if (!current || (order.status === 'picked_up' && current.status !== 'picked_up')) currentByRider.set(order.riderId, order);
  }
  if (currentByRider.size === 0) return { moved: 0, pickedUp: [], delivered: [] };

  const locations = await prisma.riderLocation.findMany({ where: { riderId: { in: [...currentByRider.keys()] } } });
  const locByRider = new Map(locations.map((l) => [l.riderId, l]));

  const broadcast = [];
  const pickedUp = [];
  const delivered = [];
  const changedOrders = [];

  for (const [riderId, order] of currentByRider) {
    const loc = locByRider.get(riderId);
    if (!loc) continue;
    const toStore = order.status === 'rider_assigned';
    const target = toStore
      ? { latitude: order.store.latitude, longitude: order.store.longitude }
      : { latitude: order.customerLatitude, longitude: order.customerLongitude };
    const next = stepToward(loc, target, stepMeters);

    try {
      const updatedAt = new Date();
      await prisma.$transaction(async (tx) => {
        await tx.riderLocation.update({ where: { riderId }, data: { latitude: next.latitude, longitude: next.longitude, updatedAt } });
        if (next.arrived) {
          if (toStore) await transitionOrder(tx, order, 'picked_up', { pickedUpAt: updatedAt });
          else await transitionOrder(tx, order, 'delivered', { deliveredAt: updatedAt });
        }
      });
      broadcast.push({ riderId, latitude: next.latitude, longitude: next.longitude, updatedAt });
      if (next.arrived) {
        (toStore ? pickedUp : delivered).push(order.id);
        changedOrders.push(order.id);
      }
    } catch (err) {
      console.error(`[movement] rider ${riderId} tick failed:`, err.message);
    }
  }

  emitRiderLocations(broadcast);
  for (const id of changedOrders) await publishOrder(id);
  return { moved: broadcast.length, pickedUp, delivered };
}
