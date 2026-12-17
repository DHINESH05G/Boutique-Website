import { ApiError } from '../utils/ApiError.js';

/**
 * Validates req[source] against a Zod schema.
 * Validated data is exposed on req.valid[source] (and replaces req.body for 'body').
 * (In Express 5, req.query is a read-only getter — hence req.valid.query.)
 */
export const validate = (schema, source = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[source] ?? {});
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      field: issue.path.join('.') || source,
      message: issue.message,
    }));
    return next(new ApiError(422, details[0]?.message || 'Validation failed', details, 'VALIDATION_ERROR'));
  }
  if (source === 'body') req.body = result.data;
  req.valid = { ...(req.valid || {}), [source]: result.data };
  return next();
};
