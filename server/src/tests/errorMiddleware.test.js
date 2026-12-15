import { describe, expect, it, vi } from 'vitest';
import { ZodError, z } from 'zod';
import { errorMiddleware } from '../middleware/errorMiddleware.js';
import { ApiError } from '../utils/ApiError.js';

function createMockRes() {
  const res = {
    statusCode: null,
    body: null,
    status: vi.fn(function status(code) {
      res.statusCode = code;
      return res;
    }),
    json: vi.fn(function json(payload) {
      res.body = payload;
      return res;
    }),
  };
  return res;
}

describe('errorMiddleware', () => {
  it('maps Mongoose VersionError to HTTP 409 CONFLICT with version details', () => {
    const res = createMockRes();
    const err = Object.assign(new Error('No matching document found'), {
      name: 'VersionError',
      version: 3,
    });

    errorMiddleware(err, {}, res, vi.fn());

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.body).toEqual({
      error: {
        code: 'CONFLICT',
        message: 'Resource was modified by another request',
        details: { version: 3 },
      },
    });
  });

  describe('entity.too.large -> HTTP 413 PAYLOAD_TOO_LARGE', () => {
    it('includes limit details when limit is provided', () => {
      const res = createMockRes();
      const err = { type: 'entity.too.large', limit: 102400, length: 204800 };

      errorMiddleware(err, {}, res, vi.fn());

      expect(res.status).toHaveBeenCalledWith(413);
      expect(res.body).toEqual({
        error: {
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Request payload exceeds size limit',
          details: { limit: 102400 },
        },
      });
    });

    it('falls back to length when limit is omitted', () => {
      const res = createMockRes();
      const err = { type: 'entity.too.large', length: 65536 };

      errorMiddleware(err, {}, res, vi.fn());

      expect(res.status).toHaveBeenCalledWith(413);
      expect(res.body).toEqual({
        error: {
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Request payload exceeds size limit',
          details: { limit: 65536 },
        },
      });
    });

    it('omits details when neither limit nor length is present', () => {
      const res = createMockRes();
      const err = { type: 'entity.too.large' };

      errorMiddleware(err, {}, res, vi.fn());

      expect(res.status).toHaveBeenCalledWith(413);
      expect(res.body).toEqual({
        error: {
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Request payload exceeds size limit',
        },
      });
      expect(res.body.error).not.toHaveProperty('details');
    });
  });

  it('maps entity.parse.failed to HTTP 400 INVALID_JSON', () => {
    const res = createMockRes();
    const err = { type: 'entity.parse.failed' };

    errorMiddleware(err, {}, res, vi.fn());

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.body).toEqual({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body',
      },
    });
  });

  describe('CastError -> HTTP 400 INVALID_ID', () => {
    it('formats message with the offending path when present', () => {
      const res = createMockRes();
      const err = { name: 'CastError', path: 'id' };

      errorMiddleware(err, {}, res, vi.fn());

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.body).toEqual({
        error: {
          code: 'INVALID_ID',
          message: 'Invalid id',
        },
      });
    });

    it('falls back to "Invalid identifier" when path is absent', () => {
      const res = createMockRes();
      const err = { name: 'CastError' };

      errorMiddleware(err, {}, res, vi.fn());

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.body).toEqual({
        error: {
          code: 'INVALID_ID',
          message: 'Invalid identifier',
        },
      });
    });
  });

  describe('duplicate key 11000 -> HTTP 409 DUPLICATE_KEY', () => {
    it('handles top-level code 11000 with keyValue', () => {
      const res = createMockRes();
      const err = { code: 11000, keyValue: { email: 'demo@opspulse.dev' } };

      errorMiddleware(err, {}, res, vi.fn());

      expect(res.status).toHaveBeenCalledWith(409);
      expect(res.body).toEqual({
        error: {
          code: 'DUPLICATE_KEY',
          message: 'Duplicate value for email',
          details: { email: 'demo@opspulse.dev' },
        },
      });
    });

    it('handles nested cause.code 11000 and missing keyValue fallback', () => {
      const resNested = createMockRes();
      errorMiddleware(
        { cause: { code: 11000, keyValue: { incidentKey: 'INC-101' } } },
        {},
        resNested,
        vi.fn(),
      );

      expect(resNested.status).toHaveBeenCalledWith(409);
      expect(resNested.body).toEqual({
        error: {
          code: 'DUPLICATE_KEY',
          message: 'Duplicate value for incidentKey',
          details: { incidentKey: 'INC-101' },
        },
      });

      const resFallback = createMockRes();
      errorMiddleware({ code: 11000 }, {}, resFallback, vi.fn());

      expect(resFallback.status).toHaveBeenCalledWith(409);
      expect(resFallback.body).toEqual({
        error: {
          code: 'DUPLICATE_KEY',
          message: 'Duplicate value for unique field',
          details: {},
        },
      });
    });
  });

  it('normalizes ApiError, ZodError, Mongoose ValidationError, JWT errors, and unknown errors', () => {
    const apiRes = createMockRes();
    errorMiddleware(ApiError.conflict('Bad transition', 'INVALID_TRANSITION', { from: 'open' }), {}, apiRes, vi.fn());
    expect(apiRes.statusCode).toBe(409);
    expect(apiRes.body).toEqual({
      error: {
        code: 'INVALID_TRANSITION',
        message: 'Bad transition',
        details: { from: 'open' },
      },
    });

    const parsed = z.object({ title: z.string().min(3) }).safeParse({ title: 'a' });
    const zodRes = createMockRes();
    errorMiddleware(new ZodError(parsed.error.issues), {}, zodRes, vi.fn());
    expect(zodRes.statusCode).toBe(400);
    expect(zodRes.body.error.code).toBe('VALIDATION_ERROR');
    expect(zodRes.body.error.details[0].path).toBe('title');

    const valRes = createMockRes();
    errorMiddleware(
      {
        name: 'ValidationError',
        errors: { service: { path: 'service', message: 'Service name is required' } },
      },
      {},
      valRes,
      vi.fn(),
    );
    expect(valRes.statusCode).toBe(400);
    expect(valRes.body).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Database validation failed',
        details: [{ path: 'service', message: 'Service name is required' }],
      },
    });

    const expiredRes = createMockRes();
    errorMiddleware({ name: 'TokenExpiredError' }, {}, expiredRes, vi.fn());
    expect(expiredRes.statusCode).toBe(401);
    expect(expiredRes.body.error.code).toBe('TOKEN_EXPIRED');

    const unknownRes = createMockRes();
    errorMiddleware(new Error('boom'), {}, unknownRes, vi.fn());
    expect(unknownRes.statusCode).toBe(500);
    expect(unknownRes.body).toEqual({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  });
});
