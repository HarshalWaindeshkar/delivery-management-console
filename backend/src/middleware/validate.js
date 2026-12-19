import { AppError } from '../utils/errors.js';

/** Validates req[source] with a zod schema and replaces it with the parsed value. */
export const validate = (schema, source = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    const summary = details.map((d) => (d.field ? `${d.field}: ${d.message}` : d.message)).join('; ');
    return next(new AppError(400, 'VALIDATION_ERROR', summary || 'Invalid input', details));
  }
  req[source] = result.data;
  next();
};
