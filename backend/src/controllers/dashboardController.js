import { env } from '../config/env.js';
import * as dashboard from '../services/dashboardService.js';

export const stats = async (_req, res) => res.json({ success: true, data: await dashboard.getStats() });
export const analytics = async (_req, res) => res.json({ success: true, data: await dashboard.getAnalytics() });
export const config = (_req, res) =>
  res.json({
    success: true,
    data: {
      autoCancelSeconds: env.autoCancelSeconds,
      maxActiveOrders: env.maxActiveOrders,
      movementIntervalMs: env.movementIntervalMs,
      riderSpeedMps: env.riderSpeedMps,
      jobsEnabled: env.jobsEnabled,
    },
  });
