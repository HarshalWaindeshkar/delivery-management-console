import { z } from 'zod';
import { ORDER_STATUSES } from './orderStatus.js';

export const loginSchema = z.object({
  email: z.string({ required_error: 'email is required' }).trim().toLowerCase().email('must be a valid email'),
  password: z.string({ required_error: 'password is required' }).min(1, 'password is required').max(200),
});

// Strict numbers (no string coercion) so malformed input is rejected, not guessed at.
export const createOrderSchema = z.object({
  customerName: z.string({ required_error: 'customerName is required' }).trim().min(2, 'must be at least 2 characters').max(100),
  storeId: z.number({ required_error: 'storeId is required', invalid_type_error: 'must be a number' }).int().positive(),
  customerLatitude: z.number({ required_error: 'customerLatitude is required', invalid_type_error: 'must be a number' }).min(-90, 'must be between -90 and 90').max(90, 'must be between -90 and 90'),
  customerLongitude: z.number({ required_error: 'customerLongitude is required', invalid_type_error: 'must be a number' }).min(-180, 'must be between -180 and 180').max(180, 'must be between -180 and 180'),
  amount: z.number({ required_error: 'amount is required', invalid_type_error: 'must be a number' }).positive('must be greater than 0').max(1_000_000, 'is too large'),
});

export const idParamSchema = z.object({ id: z.coerce.number().int().positive('must be a positive integer') });

export const listOrdersSchema = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const riderOrdersQuerySchema = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  active: z.enum(['true', 'false']).optional().transform((v) => v === 'true'),
});
