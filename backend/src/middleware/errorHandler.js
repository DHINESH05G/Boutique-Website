import { ApiError } from '../utils/ApiError.js';

export const notFound = (req, res, next) => {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`, null, 'NOT_FOUND'));
};

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  let status = 500;
  let message = 'Something went wrong. Please try again.';
  let details = null;
  let code;

  if (err instanceof ApiError) {
    status = err.status;
    message = err.message;
    details = err.details;
    code = err.code;
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Invalid JSON body.';
  } else if (err.code === 'ER_DUP_ENTRY') {
    status = 409;
    message = 'A record with these details already exists.';
  } else if (err.code === 'LIMIT_FILE_SIZE') {
    status = 400;
    message = 'File is too large (max 5 MB).';
  } else if (err.name === 'MulterError') {
    status = 400;
    message = err.message;
  }

  if (status >= 500) {
    console.error('💥 Unhandled error:', err);
  }

  res.status(status).json({
    success: false,
    message,
    ...(code ? { code } : {}),
    ...(details ? { details } : {}),
  });
}
