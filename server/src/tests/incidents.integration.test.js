import './helpers/setupTestEnv.js';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { Incident } from '../models/Incident.js';
import { IncidentEvent } from '../models/IncidentEvent.js';
import { computeSlaTargets } from '../services/slaService.js';
import {
  cleanupAndUnlockTestDb,
  clearTestCollections,
  connectAndLockTestDb,
} from './helpers/testDb.js';

const MINUTE_MS = 60_000;
const app = createApp();
let lockOwner = null;

async function createAuthContext(email = 'qa@opspulse.dev', name = 'QA Engineer', role = 'engineer') {
  const res = await request(app).post('/api/auth/register').send({
    name,
    email,
    password: 'Password123!',
    role,
  });
  return {
    token: res.body.token,
    user: res.body.user,
  };
}

describe('Incidents API integration', () => {
  beforeAll(async () => {
    lockOwner = await connectAndLockTestDb();
  }, 50_000);

  beforeEach(async () => {
    await clearTestCollections();
  });

  afterAll(async () => {
    await cleanupAndUnlockTestDb(lockOwner);
  }, 30_000);

  describe('Authentication guard (401)', () => {
    it('rejects unauthenticated requests across all incident endpoints', async () => {
      const fakeId = '650000000000000000000001';
      const responses = await Promise.all([
        request(app).get('/api/incidents'),
        request(app).post('/api/incidents').send({}),
        request(app).get(`/api/incidents/${fakeId}`),
        request(app).patch(`/api/incidents/${fakeId}`).send({ status: 'investigating' }),
        request(app).post(`/api/incidents/${fakeId}/notes`).send({ message: 'test' }),
        request(app).delete(`/api/incidents/${fakeId}`),
      ]);

      for (const res of responses) {
        expect(res.status).toBe(401);
        expect(res.body.error.code).toBe('UNAUTHORIZED');
      }
    });
  });

  describe('POST /api/incidents', () => {
    it('creates incidents with sequential INC-XXX keys, SLA targets, and created events', async () => {
      const { token, user } = await createAuthContext();

      const first = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Redis cluster high CPU saturation',
          description: 'Primary Redis shard CPU exceeded 95% causing auth timeouts.',
          service: 'session-cache',
          environment: 'production',
          severity: 'SEV-1',
        });

      expect(first.status).toBe(201);
      const inc1 = first.body.incident;
      expect(inc1.incidentKey).toBe('INC-101');
      expect(inc1.status).toBe('open');
      expect(inc1.reporter._id).toBe(user._id);
      expect(inc1.slaTargets.ackMinutes).toBe(15);
      expect(inc1.slaTargets.resolveMinutes).toBe(120);

      const createdMs = new Date(inc1.createdAt).getTime();
      expect(new Date(inc1.slaTargets.ackDueAt).getTime()).toBe(createdMs + 15 * MINUTE_MS);
      expect(new Date(inc1.slaTargets.resolveDueAt).getTime()).toBe(createdMs + 120 * MINUTE_MS);
      expect(inc1.slaEvaluation.activeTarget).toBe('ack');
      expect(inc1.slaEvaluation.slaStatus).toBe('on_track');

      const second = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Elevated checkout latency',
          description: 'PgBouncer wait queue spiking during batch processing.',
          service: 'payments-api',
          severity: 'SEV-2',
        });

      expect(second.status).toBe(201);
      expect(second.body.incident.incidentKey).toBe('INC-102');
      expect(second.body.incident.environment).toBe('production');
      expect(second.body.incident.slaTargets.ackMinutes).toBe(30);
      expect(second.body.incident.slaTargets.resolveMinutes).toBe(240);

      const third = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Webhook consumer lag',
          description: 'Kafka consumer lag crossed 30k messages on notifications.',
          service: 'notifications-worker',
          severity: 'SEV-3',
        });

      expect(third.status).toBe(201);
      expect(third.body.incident.incidentKey).toBe('INC-103');

      const events = await IncidentEvent.find({ incident: inc1._id });
      expect(events).toHaveLength(1);
      expect(events[0].eventType).toBe('created');
      expect(events[0].message).toContain('INC-101');
    });

    it('returns 400 VALIDATION_ERROR on invalid incident payload', async () => {
      const { token } = await createAuthContext();

      const res = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Hi',
          description: 'bad',
          service: 'a',
          severity: 'SEV-9',
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('GET /api/incidents (filtering, search, and pagination)', () => {
    it('supports status, severity, service, slaStatus, q filters and pagination', async () => {
      const { user, token } = await createAuthContext();
      const now = Date.now();
      const reporterId = new mongoose.Types.ObjectId(user._id);

      const specs = [
        {
          incidentKey: 'INC-101',
          title: 'Checkout database lock storm',
          description: 'Payments primary database blocked by long-running analytics transaction.',
          service: 'payments-api',
          environment: 'production',
          severity: 'SEV-1',
          status: 'open',
          createdAt: new Date(now - 25 * MINUTE_MS),
          acknowledgedAt: null,
          resolvedAt: null,
        },
        {
          incidentKey: 'INC-102',
          title: 'Payment webhook retry backoff',
          description: 'Upstream gateway returning intermittent 502 responses on settlement.',
          service: 'payments-api',
          environment: 'production',
          severity: 'SEV-2',
          status: 'investigating',
          createdAt: new Date(now - 200 * MINUTE_MS),
          acknowledgedAt: new Date(now - 190 * MINUTE_MS),
          resolvedAt: null,
        },
        {
          incidentKey: 'INC-103',
          title: 'Session cache memory pressure',
          description: 'Redis memory utilization reached 82% on cluster node 03.',
          service: 'session-cache',
          environment: 'production',
          severity: 'SEV-3',
          status: 'open',
          createdAt: new Date(now - 10 * MINUTE_MS),
          acknowledgedAt: null,
          resolvedAt: null,
        },
        {
          incidentKey: 'INC-104',
          title: 'Edge ingress TLS handshake delay',
          description: 'OCSP cache cold start after ingress rollout in eu-west.',
          service: 'edge-ingress',
          environment: 'staging',
          severity: 'SEV-2',
          status: 'mitigated',
          createdAt: new Date(now - 30 * MINUTE_MS),
          acknowledgedAt: new Date(now - 25 * MINUTE_MS),
          mitigatedAt: new Date(now - 10 * MINUTE_MS),
          resolvedAt: null,
        },
        {
          incidentKey: 'INC-105',
          title: 'Invoice PDF worker heap spike',
          description: 'Background billing worker restarted during statement export.',
          service: 'billing-worker',
          environment: 'dev',
          severity: 'SEV-4',
          status: 'resolved',
          createdAt: new Date(now - 100 * MINUTE_MS),
          acknowledgedAt: new Date(now - 90 * MINUTE_MS),
          resolvedAt: new Date(now - 40 * MINUTE_MS),
        },
      ];

      for (const spec of specs) {
        await Incident.create({
          ...spec,
          reporter: reporterId,
          slaTargets: computeSlaTargets(spec.severity, spec.createdAt),
          updatedAt: spec.createdAt,
        });
      }

      const byStatus = await request(app)
        .get('/api/incidents?status=open')
        .set('Authorization', `Bearer ${token}`);
      expect(byStatus.status).toBe(200);
      expect(byStatus.body.items.map((i) => i.incidentKey).sort()).toEqual(['INC-101', 'INC-103']);

      const byActive = await request(app)
        .get('/api/incidents?status=active')
        .set('Authorization', `Bearer ${token}`);
      expect(byActive.status).toBe(200);
      expect(byActive.body.pagination.total).toBe(4);
      expect(byActive.body.items.every((i) => i.status !== 'resolved')).toBe(true);

      const bySeverity = await request(app)
        .get('/api/incidents?severity=SEV-2')
        .set('Authorization', `Bearer ${token}`);
      expect(bySeverity.status).toBe(200);
      expect(bySeverity.body.items.map((i) => i.incidentKey).sort()).toEqual(['INC-102', 'INC-104']);

      const byService = await request(app)
        .get('/api/incidents?service=PAYMENTS-API')
        .set('Authorization', `Bearer ${token}`);
      expect(byService.status).toBe(200);
      expect(byService.body.items.map((i) => i.incidentKey).sort()).toEqual(['INC-101', 'INC-102']);

      const byBreachedSla = await request(app)
        .get('/api/incidents?slaStatus=breached')
        .set('Authorization', `Bearer ${token}`);
      expect(byBreachedSla.status).toBe(200);
      expect(byBreachedSla.body.items.map((i) => i.incidentKey)).toEqual(['INC-101']);

      const byAtRiskSla = await request(app)
        .get('/api/incidents?slaStatus=at_risk')
        .set('Authorization', `Bearer ${token}`);
      expect(byAtRiskSla.status).toBe(200);
      expect(byAtRiskSla.body.items.map((i) => i.incidentKey)).toEqual(['INC-102']);

      const bySearchQ = await request(app)
        .get('/api/incidents?q=OCSP')
        .set('Authorization', `Bearer ${token}`);
      expect(bySearchQ.status).toBe(200);
      expect(bySearchQ.body.items.map((i) => i.incidentKey)).toEqual(['INC-104']);

      const page1 = await request(app)
        .get('/api/incidents?page=1&limit=2&sort=incidentKey')
        .set('Authorization', `Bearer ${token}`);
      expect(page1.status).toBe(200);
      expect(page1.body.pagination).toEqual({
        page: 1,
        limit: 2,
        total: 5,
        totalPages: 3,
      });
      expect(page1.body.items.map((i) => i.incidentKey)).toEqual(['INC-101', 'INC-102']);

      const page2 = await request(app)
        .get('/api/incidents?page=2&limit=2&sort=incidentKey')
        .set('Authorization', `Bearer ${token}`);
      expect(page2.status).toBe(200);
      expect(page2.body.items.map((i) => i.incidentKey)).toEqual(['INC-103', 'INC-104']);

      const slaPaged = await request(app)
        .get('/api/incidents?slaStatus=on_track&page=1&limit=1&sort=incidentKey')
        .set('Authorization', `Bearer ${token}`);
      expect(slaPaged.status).toBe(200);
      expect(slaPaged.body.pagination).toEqual({
        page: 1,
        limit: 1,
        total: 2,
        totalPages: 2,
      });
      expect(slaPaged.body.items).toHaveLength(1);
    });
  });

  describe('GET /api/incidents/:id, PATCH transitions, notes & CastError', () => {
    it('returns { incident, events }, enforces status transitions, records timeline events, and adds notes', async () => {
      const { token, user } = await createAuthContext('lead@opspulse.dev', 'Maya Chen', 'lead');
      const assigneeCtx = await createAuthContext('eng@opspulse.dev', 'Alex Rivera', 'engineer');

      const created = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'API gateway 502 spike',
          description: 'Upstream connection resets observed across edge nodes.',
          service: 'edge-ingress',
          severity: 'SEV-2',
        });
      const incidentId = created.body.incident._id;

      // open -> investigating
      const toInvestigating = await request(app)
        .patch(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          status: 'investigating',
          assignee: assigneeCtx.user._id,
        });
      expect(toInvestigating.status).toBe(200);
      expect(toInvestigating.body.incident.status).toBe('investigating');
      expect(toInvestigating.body.incident.acknowledgedAt).not.toBeNull();
      expect(toInvestigating.body.incident.assignee._id).toBe(assigneeCtx.user._id);

      // investigating -> mitigated
      const toMitigated = await request(app)
        .patch(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ status: 'mitigated' });
      expect(toMitigated.status).toBe(200);
      expect(toMitigated.body.incident.status).toBe('mitigated');
      expect(toMitigated.body.incident.mitigatedAt).not.toBeNull();

      // Invalid transition: mitigated -> open
      const invalidFromMitigated = await request(app)
        .patch(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ status: 'open' });
      expect(invalidFromMitigated.status).toBe(400);
      expect(invalidFromMitigated.body.error.code).toBe('INVALID_STATUS_TRANSITION');
      expect(invalidFromMitigated.body.error.details).toEqual({
        from: 'mitigated',
        to: 'open',
        allowed: ['investigating', 'resolved'],
      });

      // Add note
      const noteRes = await request(app)
        .post(`/api/incidents/${incidentId}/notes`)
        .set('Authorization', `Bearer ${token}`)
        .send({ message: 'Drained unhealthy ingress pods; error rate returning to 0%.' });
      expect(noteRes.status).toBe(201);
      expect(noteRes.body.event.eventType).toBe('note_added');
      expect(noteRes.body.event.actor._id).toBe(user._id);
      expect(noteRes.body.event.message).toContain('Drained unhealthy ingress pods');

      // mitigated -> resolved
      const toResolved = await request(app)
        .patch(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          status: 'resolved',
          resolutionSummary: 'Updated ALB deregistration delay to 60s.',
        });
      expect(toResolved.status).toBe(200);
      expect(toResolved.body.incident.status).toBe('resolved');
      expect(toResolved.body.incident.resolvedAt).not.toBeNull();
      expect(toResolved.body.incident.resolutionSummary).toBe(
        'Updated ALB deregistration delay to 60s.',
      );
      expect(toResolved.body.incident.slaEvaluation.slaStatus).toBe('met');

      // Invalid transition: resolved -> open
      const invalidFromResolved = await request(app)
        .patch(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ status: 'open' });
      expect(invalidFromResolved.status).toBe(400);
      expect(invalidFromResolved.body.error.code).toBe('INVALID_STATUS_TRANSITION');

      // Reopen: resolved -> investigating clears resolvedAt
      const reopened = await request(app)
        .patch(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ status: 'investigating', severity: 'SEV-1' });
      expect(reopened.status).toBe(200);
      expect(reopened.body.incident.status).toBe('investigating');
      expect(reopened.body.incident.resolvedAt).toBeNull();
      expect(reopened.body.incident.acknowledgedAt).not.toBeNull();
      expect(reopened.body.incident.slaTargets.ackMinutes).toBe(15);

      const detailRes = await request(app)
        .get(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.incident._id).toBe(incidentId);
      const eventTypes = detailRes.body.events.map((ev) => ev.eventType);
      expect(eventTypes).toEqual([
        'created',
        'status_changed',
        'assigned',
        'status_changed',
        'note_added',
        'status_changed',
        'status_changed',
        'severity_changed',
      ]);
    });

    it('returns 400 INVALID_ID on invalid ObjectId (Mongoose CastError) and 404 when missing', async () => {
      const { token } = await createAuthContext();

      const badGet = await request(app)
        .get('/api/incidents/not-a-valid-id')
        .set('Authorization', `Bearer ${token}`);
      expect(badGet.status).toBe(400);
      expect(badGet.body.error.code).toBe('INVALID_ID');

      const badPatch = await request(app)
        .patch('/api/incidents/bad-id-123')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: 'Updated incident title' });
      expect(badPatch.status).toBe(400);
      expect(badPatch.body.error.code).toBe('INVALID_ID');

      const badDelete = await request(app)
        .delete('/api/incidents/bad-id-123')
        .set('Authorization', `Bearer ${token}`);
      expect(badDelete.status).toBe(400);
      expect(badDelete.body.error.code).toBe('INVALID_ID');

      const missing = await request(app)
        .get('/api/incidents/650000000000000000000001')
        .set('Authorization', `Bearer ${token}`);
      expect(missing.status).toBe(404);
      expect(missing.body.error.code).toBe('INCIDENT_NOT_FOUND');
    });
  });

  describe('DELETE /api/incidents/:id (cascade delete)', () => {
    it('deletes the incident and cascades all associated IncidentEvents without affecting other incidents', async () => {
      const { token } = await createAuthContext();

      const incARes = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Incident to cascade delete',
          description: 'Testing cascade delete removes timeline events cleanly.',
          service: 'auth-gateway',
          severity: 'SEV-2',
        });
      const incAId = incARes.body.incident._id;

      await request(app)
        .post(`/api/incidents/${incAId}/notes`)
        .set('Authorization', `Bearer ${token}`)
        .send({ message: 'Diagnostic note before deletion' });

      const incBRes = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Remaining unrelated incident',
          description: 'This incident and its timeline events must remain intact.',
          service: 'billing-worker',
          severity: 'SEV-3',
        });
      const incBId = incBRes.body.incident._id;

      expect(await IncidentEvent.countDocuments({ incident: incAId })).toBe(2);
      expect(await IncidentEvent.countDocuments({ incident: incBId })).toBe(1);

      const delRes = await request(app)
        .delete(`/api/incidents/${incAId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(delRes.status).toBe(200);
      expect(delRes.body).toEqual({ deleted: true, id: incAId });

      const getDeleted = await request(app)
        .get(`/api/incidents/${incAId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(getDeleted.status).toBe(404);

      expect(await Incident.countDocuments({ _id: incAId })).toBe(0);
      expect(await IncidentEvent.countDocuments({ incident: incAId })).toBe(0);
      expect(await IncidentEvent.countDocuments({ incident: incBId })).toBe(1);
    });
  });
});
