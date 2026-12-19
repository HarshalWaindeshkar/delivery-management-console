import * as riders from '../services/riderService.js';
import { prisma } from '../config/prisma.js';

export const list = async (_req, res) => res.json({ success: true, data: await riders.listRiders() });

/** Lightweight payload for the live map. */
export const locations = async (_req, res) => {
  const all = await riders.listRiders();
  const data = all
    .filter((r) => r.location)
    .map((r) => ({
      riderId: r.id,
      name: r.name,
      latitude: r.location.latitude,
      longitude: r.location.longitude,
      updatedAt: r.location.updatedAt,
      activeOrderCount: r.activeOrderCount,
      available: r.available,
      orders: r.activeOrders,
    }));
  res.json({ success: true, data });
};

export const getOne = async (req, res) => res.json({ success: true, data: await riders.getRider(req.params.id) });
export const getOrders = async (req, res) => {
  await riders.getRider(req.params.id); // 404 when the rider doesn't exist
  res.json({ success: true, data: await riders.getRiderOrders(req.params.id, req.query) });
};

// ---- endpoints for the logged-in rider (always scoped to req.user.id) ----
export const myOrders = async (req, res) => res.json({ success: true, data: await riders.getMyOrders(req.user.id, req.query) });
export const myProfile = async (req, res) => {
  const profile = await riders.getRider(req.user.id);
  const total = await prisma.order.count({ where: { riderId: req.user.id } });
  res.json({ success: true, data: { ...profile, totalOrders: total } });
};
