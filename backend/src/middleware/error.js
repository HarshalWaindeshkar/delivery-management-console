import { AppError } from '../utils/errors.js';
import { env } from '../config/env.js';

export const notFound = (req, _res, next) =>
  next(new AppError(404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`));

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.status).json({ success: false, error: { code: err.code, message: err.message, details: err.details } });
  }
  // Raised by the database trigger that guards the 2-active-orders rule.
  if (String(err?.message || '').includes('RIDER_LIMIT_EXCEEDED') || err?.cause?.message?.includes?.('RIDER_LIMIT_EXCEEDED')) {
    return res.status(409).json({ success: false, error: { code: 'RIDER_LIMIT_EXCEEDED', message: 'Rider already has the maximum of 2 active orders' } });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, error: { code: 'BAD_JSON', message: 'Request body is not valid JSON' } });
  }
  console.error('[error]', err);
  res.status(500).json({
    success: false,
    error: { code: 'INTERNAL_ERROR', message: env.isProd ? 'Something went wrong' : err.message },
  });
}
