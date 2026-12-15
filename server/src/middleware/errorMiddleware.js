import { ZodError } from 'zod';
import { ApiError } from '../utils/ApiError.js';

function formatErrorPayload(code, message, details) {
  return {
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
    },
  };
}

/**
 * Centralized Express error handler mapping domain, validation, Mongoose, and JWT errors
 * into the standard { error: { code, message, details? } } envelope.
 */
export function errorMiddleware(err, _req, res, _next) {
  if (err instanceof ApiError) {
    return res
      .status(err.statusCode)
      .json(formatErrorPayload(err.code, err.message, err.details));
  }

  if (err instanceof ZodError || err?.name === 'ZodError') {
    const details = (err.issues || []).map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    return res
      .status(400)
      .json(formatErrorPayload('VALIDATION_ERROR', 'Request validation failed', details));
  }

  if (err?.name === 'CastError') {
    return res
      .status(400)
      .json(formatErrorPayload('INVALID_ID', `Invalid ${err.path || 'identifier'}`));
  }

  if (err?.name === 'ValidationError') {
    const details = Object.values(err.errors || {}).map((item) => ({
      path: item.path,
      message: item.message,
    }));
    return res
      .status(400)
      .json(formatErrorPayload('VALIDATION_ERROR', 'Database validation failed', details));
  }

  if (err?.code === 11000 || err?.cause?.code === 11000) {
    const keyValue = err.keyValue || err.cause?.keyValue || {};
    const fields = Object.keys(keyValue);
    const label = fields.length > 0 ? fields.join(', ') : 'unique field';
    return res
      .status(409)
      .json(formatErrorPayload('DUPLICATE_KEY', `Duplicate value for ${label}`, keyValue));
  }

  if (
    err?.name === 'JsonWebTokenError' ||
    err?.name === 'TokenExpiredError' ||
    err?.name === 'NotBeforeError'
  ) {
    const isExpired = err.name === 'TokenExpiredError';
    return res
      .status(401)
      .json(
        formatErrorPayload(
          isExpired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
          isExpired ? 'Authentication token expired' : 'Invalid authentication token',
        ),
      );
  }

  if (err?.name === 'VersionError') {
    return res
      .status(409)
      .json(formatErrorPayload('CONFLICT', 'Resource was modified by another request', { version: err.version }));
  }

  if (err?.type === 'entity.too.large') {
    const limit = err.limit ?? err.length;
    const details = limit !== undefined ? { limit } : undefined;
    return res
      .status(413)
      .json(formatErrorPayload('PAYLOAD_TOO_LARGE', 'Request payload exceeds size limit', details));
  }

  if (err?.type === 'entity.parse.failed') {
    return res
      .status(400)
      .json(formatErrorPayload('INVALID_JSON', 'Malformed JSON request body'));
  }

  if (process.env.NODE_ENV !== 'test') {
    console.error('[UnhandledError]', err);
  }

  return res
    .status(500)
    .json(formatErrorPayload('INTERNAL_ERROR', 'An unexpected error occurred'));
}
