import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';
import { ACTIVE_STATUSES } from '../utils/orderStatus.js';
import { haversineKm } from '../utils/geo.js';
import { orderInclude, toLocationDto, toOrderDto } from '../utils/serializers.js';

const riderInclude = {
  location: true,
  orders: { where: { status: { in: ACTIVE_STATUSES } }, include: { store: true }, orderBy: { id: 'asc' } },
};

function toRiderDto(r, delivered = 0) {
  const activeOrderCount = r.orders.length;
  return {
    id: r.id,
    name: r.name,
    email: r.email,
    location: toLocationDto(r.location),
    activeOrderCount,
    available: activeOrderCount < env.maxActiveOrders,
    deliveredCount: delivered,
    activeOrders: r.orders.map((o) => ({
      id: o.id,
      status: o.status,
      customerName: o.customerName,
      storeName: o.store?.name,
      amount: Number(o.amount),
    })),
  };
}

export async function listRiders() {
  const [riders, delivered] = await Promise.all([
    prisma.user.findMany({ where: { role: 'RIDER' }, include: riderInclude, orderBy: { id: 'asc' } }),
    prisma.order.groupBy({ by: ['riderId'], where: { status: 'delivered', riderId: { not: null } }, _count: { _all: true } }),
  ]);
  const deliveredBy = new Map(delivered.map((d) => [d.riderId, d._count._all]));
  return riders.map((r) => toRiderDto(r, deliveredBy.get(r.id) || 0));
}

export async function getRider(id) {
  const rider = await prisma.user.findFirst({ where: { id, role: 'RIDER' }, include: riderInclude });
  if (!rider) throw new AppError(404, 'RIDER_NOT_FOUND', `Rider #${id} not found`);
  const delivered = await prisma.order.count({ where: { riderId: id, status: 'delivered' } });
  return toRiderDto(rider, delivered);
}

export async function getRiderOrders(riderId, { active, status, limit = 50 } = {}) {
  const where = { riderId };
  if (status) where.status = status;
  if (active) where.status = { in: ACTIVE_STATUSES };
  const rows = await prisma.order.findMany({ where, include: orderInclude, orderBy: { id: 'desc' }, take: limit });
  return rows.map(toOrderDto);
}

/** Orders for the logged-in rider, with live progress info (distance left to the current target). */
export async function getMyOrders(riderId, filters) {
  const [orders, location] = await Promise.all([getRiderOrders(riderId, filters), prisma.riderLocation.findUnique({ where: { riderId } })]);
  return orders.map((o) => {
    if (!ACTIVE_STATUSES.includes(o.status) || !location) return o;
    const toStore = o.status === 'rider_assigned';
    const target = toStore ? o.store : { latitude: o.customerLatitude, longitude: o.customerLongitude };
    return { ...o, progress: { target: toStore ? 'store' : 'customer', distanceKm: Math.round(haversineKm(location, target) * 100) / 100 } };
  });
}
