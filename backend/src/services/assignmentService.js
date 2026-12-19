import { env } from '../config/env.js';
import { haversineKm } from '../utils/geo.js';
import { ACTIVE_STATUSES } from '../utils/orderStatus.js';
import { transitionOrder } from './orderTransitions.js';

const ASSIGN_LOCK_KEY = 424242;

/**
 * Serialises all rider-assignment work across requests and server instances.
 * The advisory lock is released automatically when the surrounding transaction ends,
 * so two simultaneous "accept" calls can never both read "rider has 1 order" and
 * both hand that rider an order.
 */
export const lockAssignments = (tx) => tx.$executeRaw`SELECT pg_advisory_xact_lock(${ASSIGN_LOCK_KEY})`;

/** Nearest rider (by Haversine distance to the store) that has fewer than 2 active orders. */
export async function findNearestRider(tx, store) {
  const [riders, counts] = await Promise.all([
    tx.user.findMany({ where: { role: 'RIDER' }, include: { location: true } }),
    tx.order.groupBy({
      by: ['riderId'],
      where: { status: { in: ACTIVE_STATUSES }, riderId: { not: null } },
      _count: { _all: true },
    }),
  ]);
  const activeByRider = new Map(counts.map((c) => [c.riderId, c._count._all]));

  const candidates = riders
    .filter((r) => r.location && (activeByRider.get(r.id) || 0) < env.maxActiveOrders)
    .map((r) => ({
      rider: r,
      distanceKm: haversineKm(r.location, store),
      active: activeByRider.get(r.id) || 0,
    }))
    // nearest first; ties → rider with fewer active orders → lowest id (deterministic)
    .sort((a, b) => a.distanceKm - b.distanceKm || a.active - b.active || a.rider.id - b.rider.id);

  return candidates[0] || null;
}

/**
 * accepted → rider_assigned. Must be called inside a transaction that holds lockAssignments().
 * Returns { riderId, distanceKm } or null when nobody is free.
 */
export async function assignOrder(tx, order) {
  const best = await findNearestRider(tx, order.store);
  if (!best) return null;
  await transitionOrder(tx, order, 'rider_assigned', { riderId: best.rider.id, assignedAt: new Date() }, { riderId: null });
  return { riderId: best.rider.id, riderName: best.rider.name, distanceKm: best.distanceKm };
}
