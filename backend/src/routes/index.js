import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler as h } from '../utils/errors.js';
import { createOrderSchema, idParamSchema, listOrdersSchema, loginSchema, riderOrdersQuerySchema } from '../utils/schemas.js';
import * as auth from '../controllers/authController.js';
import * as orders from '../controllers/orderController.js';
import * as riders from '../controllers/riderController.js';
import * as dashboard from '../controllers/dashboardController.js';

const router = Router();
const admin = authorize('ADMIN');
const rider = authorize('RIDER');
const idParam = validate(idParamSchema, 'params');

// ---- Auth (the only public route) ----
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.isTest,
  message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many login attempts, try again later' } },
});
router.post('/auth/login', loginLimiter, validate(loginSchema), h(auth.login));

// Everything below needs a valid token.
router.use(authenticate);
router.get('/auth/me', auth.me);

// ---- Orders ----
router.get('/orders', admin, validate(listOrdersSchema, 'query'), h(orders.list));
router.get('/orders/board', admin, h(orders.board));
router.post('/orders', admin, validate(createOrderSchema), h(orders.create));
router.get('/orders/:id', idParam, h(orders.getOne)); // admin: any order, rider: own orders only
router.patch('/orders/:id/accept', admin, idParam, h(orders.accept));
router.patch('/orders/:id/cancel', admin, idParam, h(orders.cancel));

// ---- Riders (admin) ---- NOTE: /locations must be declared before /:id
router.get('/riders', admin, h(riders.list));
router.get('/riders/locations', admin, h(riders.locations));
router.get('/riders/:id', admin, idParam, h(riders.getOne));
router.get('/riders/:id/orders', admin, idParam, validate(riderOrdersQuerySchema, 'query'), h(riders.getOrders));

// ---- Logged-in rider ----
router.get('/rider/my-orders', rider, validate(riderOrdersQuerySchema, 'query'), h(riders.myOrders));
router.get('/rider/my-profile', rider, h(riders.myProfile));

// ---- Dashboard (admin) ----
router.get('/dashboard/stats', admin, h(dashboard.stats));
router.get('/dashboard/analytics', admin, h(dashboard.analytics));
router.get('/dashboard/config', admin, dashboard.config);

// ---- Stores (needed by the create-order form) ----
router.get(
  '/stores',
  admin,
  h(async (_req, res) => {
    const { prisma } = await import('../config/prisma.js');
    res.json({ success: true, data: await prisma.store.findMany({ orderBy: { name: 'asc' } }) });
  })
);

export default router;
