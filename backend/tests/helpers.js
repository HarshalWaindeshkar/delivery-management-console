import bcrypt from 'bcryptjs';
import supertest from 'supertest';
import { prisma } from '../src/config/prisma.js';
import { createApp } from '../src/app.js';
import { signToken } from '../src/middleware/auth.js';

export { prisma };
export const request = supertest(createApp());
export const PASSWORD = 'Passw0rd!';

export const resetDb = () => prisma.$executeRawUnsafe('TRUNCATE "Order","RiderLocation","Store","User" RESTART IDENTITY CASCADE');
export const auth = (user) => ({ Authorization: `Bearer ${signToken(user)}` });

/**
 * Store at (21.14, 79.08). Riders sit at increasing distance from it:
 *   near ≈ 0.15 km, mid ≈ 1.5 km, far ≈ 5 km.
 */
export const STORE_POS = { latitude: 21.14, longitude: 79.08 };
export async function seedBasics({ riders = ['near', 'mid', 'far'] } = {}) {
  const hash = await bcrypt.hash(PASSWORD, 4);
  const admin = await prisma.user.create({ data: { name: 'Admin', email: 'admin@test.com', password: hash, role: 'ADMIN' } });
  const store = await prisma.store.create({ data: { name: 'Test Store', address: 'Nagpur', ...STORE_POS } });
  const offsets = { near: 0.0015, mid: 0.015, far: 0.045 };
  const out = {};
  for (const key of riders) {
    out[key] = await prisma.user.create({
      data: {
        name: `Rider ${key}`,
        email: `${key}@test.com`,
        password: hash,
        role: 'RIDER',
        location: { create: { latitude: STORE_POS.latitude + offsets[key], longitude: STORE_POS.longitude } },
      },
    });
  }
  return { admin, store, riders: out };
}

export const newOrder = (storeId, data = {}) =>
  prisma.order.create({ data: { customerName: 'Test Customer', storeId, customerLatitude: 21.15, customerLongitude: 79.09, amount: 250, ...data } });

export const orderPayload = (storeId, over = {}) => ({ customerName: 'Jane Doe', storeId, customerLatitude: 21.15, customerLongitude: 79.09, amount: 350, ...over });
