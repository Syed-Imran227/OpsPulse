import { ApiError } from '../utils/ApiError.js';

/**
 * Forward unmatched routes to error middleware as a structured 404.
 */
export function notFoundMiddleware(req, _res, next) {
  next(
    ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`, 'ROUTE_NOT_FOUND'),
  );
}
