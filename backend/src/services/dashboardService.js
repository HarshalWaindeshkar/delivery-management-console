import { prisma } from '../config/prisma.js';
import { ACTIVE_STATUSES, ORDER_STATUSES } from '../utils/orderStatus.js';
import { orderInclude, toOrderDto } from '../utils/serializers.js';
import { listRiders } from './riderService.js';

export async function getStats() {
  const [grouped, riders, recent, activity] = await Promise.all([
    prisma.order.groupBy({ by: ['status'], _count: { _all: true } }),
    listRiders(),
    prisma.order.findMany({ include: orderInclude, orderBy: { id: 'desc' }, take: 8 }),
    prisma.$queryRaw`
      SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS day,
             COUNT(*)::int AS orders,
             COUNT(*) FILTER (WHERE status = 'delivered')::int AS delivered,
             COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled
      FROM "Order" WHERE "createdAt" >= now() - interval '7 days'
      GROUP BY 1 ORDER BY 1`,
  ]);

  const byStatus = Object.fromEntries(ORDER_STATUSES.map((s) => [s, 0]));
  for (const g of grouped) byStatus[g.status] = g._count._all;
  const available = riders.filter((r) => r.available).length;

  return {
    totalOrders: Object.values(byStatus).reduce((a, b) => a + b, 0),
    placedOrders: byStatus.placed,
    activeDeliveries: ACTIVE_STATUSES.reduce((sum, s) => sum + byStatus[s], 0),
    deliveredOrders: byStatus.delivered,
    cancelledOrders: byStatus.cancelled,
    totalRiders: riders.length,
    availableRiders: available,
    busyRiders: riders.length - available,
    byStatus,
    recentOrders: recent.map(toOrderDto),
    deliveryActivity: activity,
    riders: riders.map((r) => ({ id: r.id, name: r.name, activeOrderCount: r.activeOrderCount, available: r.available, deliveredCount: r.deliveredCount })),
  };
}

export async function getAnalytics() {
  const [[times], [totals], perRider] = await Promise.all([
    prisma.$queryRaw`
      SELECT COALESCE(AVG(EXTRACT(EPOCH FROM ("deliveredAt" - "createdAt")) / 60), 0)::float AS "avgDeliveryMinutes",
             COALESCE(AVG(EXTRACT(EPOCH FROM ("deliveredAt" - "pickedUpAt")) / 60), 0)::float AS "avgTransitMinutes"
      FROM "Order" WHERE status = 'delivered' AND "deliveredAt" IS NOT NULL`,
    prisma.$queryRaw`
      SELECT COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
             COUNT(*) FILTER (WHERE "cancelReason" = 'auto_timeout')::int AS "autoCancelled"
      FROM "Order"`,
    prisma.$queryRaw`
      SELECT u.id AS "riderId", u.name,
             COUNT(o.id) FILTER (WHERE o.status = 'delivered')::int AS delivered,
             COUNT(o.id) FILTER (WHERE o.status IN ('rider_assigned','picked_up'))::int AS active
      FROM "User" u LEFT JOIN "Order" o ON o."riderId" = u.id
      WHERE u.role = 'RIDER' GROUP BY u.id ORDER BY delivered DESC, u.id`,
  ]);
  return {
    avgDeliveryMinutes: Math.round(times.avgDeliveryMinutes * 10) / 10,
    avgTransitMinutes: Math.round(times.avgTransitMinutes * 10) / 10,
    cancelRate: totals.total ? Math.round((totals.cancelled / totals.total) * 1000) / 10 : 0,
    cancelledOrders: totals.cancelled,
    autoCancelledOrders: totals.autoCancelled,
    ordersPerRider: perRider,
  };
}
