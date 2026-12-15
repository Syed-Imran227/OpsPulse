import './helpers/setupTestEnv.js';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { User } from '../models/User.js';
import {
  cleanupAndUnlockTestDb,
  clearTestCollections,
  connectAndLockTestDb,
} from './helpers/testDb.js';

const app = createApp();
let lockOwner = null;

describe('Auth & Health API integration', () => {
  beforeAll(async () => {
    lockOwner = await connectAndLockTestDb();
  }, 50_000);

  beforeEach(async () => {
    await clearTestCollections();
  });

  afterAll(async () => {
    await cleanupAndUnlockTestDb(lockOwner);
  }, 30_000);

  describe('GET /api/health', () => {
    it('reports healthy status with connected MongoDB', async () => {
      const res = await request(app).get('/api/health');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        ok: true,
        status: 'healthy',
        db: 'connected',
      });
    });
  });

  describe('POST /api/auth/register', () => {
    it('registers a new engineer and returns 201 with token and sanitized user', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Jordan Lee',
        email: 'Jordan.Lee@OpsPulse.dev',
        password: 'Password123!',
      });

      expect(res.status).toBe(201);
      expect(typeof res.body.token).toBe('string');
      expect(res.body.token.length).toBeGreaterThan(20);
      expect(res.body.user).toMatchObject({
        name: 'Jordan Lee',
        email: 'jordan.lee@opspulse.dev',
        role: 'engineer',
      });
      expect(res.body.user._id).toBeDefined();
      expect(res.body.user.passwordHash).toBeUndefined();
    });

    it('registers a user with lead role when explicitly requested', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Maya Chen',
        email: 'maya@opspulse.dev',
        password: 'LeadPass123!',
        role: 'lead',
      });

      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe('lead');
    });

    it('returns 409 EMAIL_EXISTS on duplicate email (case-insensitive)', async () => {
      await request(app).post('/api/auth/register').send({
        name: 'First User',
        email: 'dup@opspulse.dev',
        password: 'Password123!',
      });

      const res = await request(app).post('/api/auth/register').send({
        name: 'Second User',
        email: 'DUP@opspulse.dev',
        password: 'Password456!',
      });

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('EMAIL_EXISTS');
      expect(res.body.error.message).toMatch(/already exists/i);
    });

    it('returns 400 VALIDATION_ERROR on invalid registration payload', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'A',
        email: 'not-an-email',
        password: '123',
        role: 'superadmin',
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(Array.isArray(res.body.error.details)).toBe(true);
      const paths = res.body.error.details.map((d) => d.path);
      expect(paths).toEqual(expect.arrayContaining(['name', 'email', 'password', 'role']));
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      await request(app).post('/api/auth/register').send({
        name: 'SRE Engineer',
        email: 'sre@opspulse.dev',
        password: 'CorrectPassword1!',
      });
    });

    it('returns 200 with JWT token and user on valid credentials', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'SRE@opspulse.dev',
        password: 'CorrectPassword1!',
      });

      expect(res.status).toBe(200);
      expect(typeof res.body.token).toBe('string');
      expect(res.body.user.email).toBe('sre@opspulse.dev');
      expect(res.body.user.passwordHash).toBeUndefined();
    });

    it('returns 401 INVALID_CREDENTIALS on wrong password', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'sre@opspulse.dev',
        password: 'WrongPassword!',
      });

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    });

    it('returns 401 INVALID_CREDENTIALS for unknown email', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'missing@opspulse.dev',
        password: 'CorrectPassword1!',
      });

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    });

    it('returns 400 VALIDATION_ERROR on malformed login payload', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'bad-email',
        password: '',
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('POST /api/auth/demo', () => {
    it('provisions demo@opspulse.dev and returns 200 idempotently', async () => {
      const first = await request(app).post('/api/auth/demo');

      expect(first.status).toBe(200);
      expect(typeof first.body.token).toBe('string');
      expect(first.body.user).toMatchObject({
        name: 'Alex Rivera',
        email: 'demo@opspulse.dev',
        role: 'engineer',
      });
      expect(first.body.user.passwordHash).toBeUndefined();

      const second = await request(app).post('/api/auth/demo');
      expect(second.status).toBe(200);
      expect(second.body.user._id).toBe(first.body.user._id);

      const demoUserCount = await User.countDocuments({ email: 'demo@opspulse.dev' });
      expect(demoUserCount).toBe(1);
    });
  });

  describe('GET /api/auth/me', () => {
    it('returns 401 without Authorization header', async () => {
      const res = await request(app).get('/api/auth/me');

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('returns 401 with invalid Bearer token or wrong auth scheme', async () => {
      const badScheme = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Basic abc123');
      expect(badScheme.status).toBe(401);

      const badJwt = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer invalid.jwt.token');
      expect(badJwt.status).toBe(401);
      expect(badJwt.body.error.code).toBe('INVALID_TOKEN');
    });

    it('returns 200 with authenticated user when valid Bearer token is provided', async () => {
      const authRes = await request(app).post('/api/auth/register').send({
        name: 'Me Tester',
        email: 'me@opspulse.dev',
        password: 'Password123!',
        role: 'lead',
      });

      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${authRes.body.token}`);

      expect(res.status).toBe(200);
      expect(res.body.user).toMatchObject({
        _id: authRes.body.user._id,
        name: 'Me Tester',
        email: 'me@opspulse.dev',
        role: 'lead',
      });
      expect(res.body.user.passwordHash).toBeUndefined();
    });
  });
});
