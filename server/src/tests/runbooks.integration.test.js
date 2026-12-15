import './helpers/setupTestEnv.js';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { Incident } from '../models/Incident.js';
import { computeSlaTargets } from '../services/slaService.js';
import {
  cleanupAndUnlockTestDb,
  clearTestCollections,
  connectAndLockTestDb,
} from './helpers/testDb.js';

const MINUTE_MS = 60_000;
const app = createApp();
let lockOwner = null;

async function registerUser(email = 'runbooks-qa@opspulse.dev', name = 'Runbook QA', role = 'lead') {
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

describe('Runbooks & Analytics API integration', () => {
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
    it('rejects unauthenticated requests to runbooks and analytics endpoints', async () => {
      const fakeId = '650000000000000000000001';
      const responses = await Promise.all([
        request(app).get('/api/runbooks'),
        request(app).post('/api/runbooks').send({}),
        request(app).get(`/api/runbooks/${fakeId}`),
        request(app).patch(`/api/runbooks/${fakeId}`).send({ title: 'Updated' }),
        request(app).delete(`/api/runbooks/${fakeId}`),
        request(app).get('/api/analytics/summary'),
      ]);

      for (const res of responses) {
        expect(res.status).toBe(401);
        expect(res.body.error.code).toBe('UNAUTHORIZED');
      }
    });
  });

  describe('Runbook CRUD & incident linking/unlinking', () => {
    it('supports full runbook CRUD with sorted checklists, filtering, and pagination', async () => {
      const { token, user } = await registerUser();

      const createRes = await request(app)
        .post('/api/runbooks')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Redis Cluster Failover Recovery',
          service: 'session-cache',
          severityScope: 'SEV-1',
          summary: 'Mitigate primary Redis saturation and fail over safely.',
          markdownBody: '## Steps\nVerify replica lag before triggering failover.',
          checklist: [
            { stepOrder: 2, title: 'Trigger failover', command: 'redis-cli failover' },
            { stepOrder: 1, title: 'Check replication', command: 'redis-cli INFO replication' },
          ],
          tags: ['redis', 'failover'],
        });

      expect(createRes.status).toBe(201);
      const rb1 = createRes.body.runbook;
      expect(rb1.createdBy._id).toBe(user._id);
      expect(rb1.updatedBy._id).toBe(user._id);
      expect(rb1.checklist.map((c) => c.stepOrder)).toEqual([1, 2]);

      await request(app)
        .post('/api/runbooks')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'PostgreSQL Pool Saturation',
          service: 'payments-api',
          severityScope: 'SEV-2',
          summary: 'Inspect PgBouncer waiting clients and terminate idle locks.',
          markdownBody: '## Steps\nInspect pg_stat_activity before restarting pools.',
          tags: ['postgres', 'payments'],
        });

      const invalidCreate = await request(app)
        .post('/api/runbooks')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: 'x', service: 'y', summary: 'no', markdownBody: 'short' });
      expect(invalidCreate.status).toBe(400);
      expect(invalidCreate.body.error.code).toBe('VALIDATION_ERROR');

      const filtered = await request(app)
        .get('/api/runbooks?service=SESSION-CACHE&severityScope=SEV-1&tag=redis')
        .set('Authorization', `Bearer ${token}`);
      expect(filtered.status).toBe(200);
      expect(filtered.body.items).toHaveLength(1);
      expect(filtered.body.items[0]._id).toBe(rb1._id);

      const paged = await request(app)
        .get('/api/runbooks?page=1&limit=1')
        .set('Authorization', `Bearer ${token}`);
      expect(paged.status).toBe(200);
      expect(paged.body.pagination).toEqual({
        page: 1,
        limit: 1,
        total: 2,
        totalPages: 2,
      });

      const editor = await registerUser('editor@opspulse.dev', 'Editor User', 'engineer');
      const updateRes = await request(app)
        .patch(`/api/runbooks/${rb1._id}`)
        .set('Authorization', `Bearer ${editor.token}`)
        .send({
          title: 'Redis Cluster Failover Recovery v2',
          tags: ['redis', 'failover', 'sev-1'],
        });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.runbook.title).toBe('Redis Cluster Failover Recovery v2');
      expect(updateRes.body.runbook.updatedBy._id).toBe(editor.user._id);
      expect(updateRes.body.runbook.createdBy._id).toBe(user._id);

      const badIdRes = await request(app)
        .get('/api/runbooks/invalid-object-id')
        .set('Authorization', `Bearer ${token}`);
      expect(badIdRes.status).toBe(400);
      expect(badIdRes.body.error.code).toBe('INVALID_ID');

      const deleteRes = await request(app)
        .delete(`/api/runbooks/${rb1._id}`)
        .set('Authorization', `Bearer ${token}`);
      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body).toEqual({ deleted: true, id: rb1._id });

      const afterDeleteGet = await request(app)
        .get(`/api/runbooks/${rb1._id}`)
        .set('Authorization', `Bearer ${token}`);
      expect(afterDeleteGet.status).toBe(404);
      expect(afterDeleteGet.body.error.code).toBe('RUNBOOK_NOT_FOUND');
    });

    it('links a runbook to an incident via PATCH /api/incidents/:id and unlinks it when deleted', async () => {
      const { token } = await registerUser();

      const rbRes = await request(app)
        .post('/api/runbooks')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Kafka Consumer Lag Playbook',
          service: 'notifications-worker',
          severityScope: 'SEV-3',
          summary: 'Scale notification worker deployment and drain DLQ.',
          markdownBody: '## Steps\nCheck consumer group lag and verify downstream SMTP status.',
        });
      const runbookId = rbRes.body.runbook._id;

      const incRes = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Notifications backlog growing',
          description: 'Consumer group lag passed 40k messages in production.',
          service: 'notifications-worker',
          severity: 'SEV-3',
        });
      const incidentId = incRes.body.incident._id;
      expect(incRes.body.incident.linkedRunbook).toBeNull();

      const linkRes = await request(app)
        .patch(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ linkedRunbook: runbookId });
      expect(linkRes.status).toBe(200);
      expect(linkRes.body.incident.linkedRunbook._id).toBe(runbookId);
      expect(linkRes.body.incident.linkedRunbook.title).toBe('Kafka Consumer Lag Playbook');

      const incidentDetail = await request(app)
        .get(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(incidentDetail.body.events.some((ev) => ev.eventType === 'runbook_linked')).toBe(true);

      const rbDetail = await request(app)
        .get(`/api/runbooks/${runbookId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(rbDetail.status).toBe(200);
      expect(rbDetail.body.linkedIncidents).toHaveLength(1);
      expect(rbDetail.body.linkedIncidents[0]._id).toBe(incidentId);
      expect(rbDetail.body.linkedIncidents[0].slaEvaluation).toBeDefined();

      // Delete runbook -> must unlink incident.linkedRunbook without deleting the incident
      const delRes = await request(app)
        .delete(`/api/runbooks/${runbookId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(delRes.status).toBe(200);
      expect(delRes.body).toEqual({ deleted: true, id: runbookId });

      const afterDeleteIncident = await request(app)
        .get(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(afterDeleteIncident.status).toBe(200);
      expect(afterDeleteIncident.body.incident.linkedRunbook).toBeNull();
    });
  });

  describe('GET /api/analytics/summary', () => {
    it('returns default empty summary metrics when there are no incidents', async () => {
      const { token } = await registerUser();

      const res = await request(app)
        .get('/api/analytics/summary')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        totals: {
          all: 0,
          active: 0,
          resolved: 0,
          breachedActive: 0,
          atRiskActive: 0,
        },
        slaComplianceRate: 100,
        avgMttrMinutes: 0,
        bySeverity: {
          'SEV-1': 0,
          'SEV-2': 0,
          'SEV-3': 0,
          'SEV-4': 0,
        },
        byStatus: {
          open: 0,
          investigating: 0,
          mitigated: 0,
          resolved: 0,
        },
        topServices: [],
      });
    });

    it('accurately computes totals, slaComplianceRate, avgMttrMinutes, breakdowns, and topServices', async () => {
      const { token, user } = await registerUser();
      const reporterId = new mongoose.Types.ObjectId(user._id);
      const now = Date.now();

      const fixtures = [
        // 1. payments-api | SEV-1 | open | unack 25m -> breachedActive
        {
          incidentKey: 'INC-101',
          service: 'payments-api',
          severity: 'SEV-1',
          status: 'open',
          createdAt: new Date(now - 25 * MINUTE_MS),
          acknowledgedAt: null,
          resolvedAt: null,
        },
        // 2. payments-api | SEV-1 | resolved | MTTR=60m <= 120m -> met
        {
          incidentKey: 'INC-102',
          service: 'payments-api',
          severity: 'SEV-1',
          status: 'resolved',
          createdAt: new Date(now - 200 * MINUTE_MS),
          acknowledgedAt: new Date(now - 190 * MINUTE_MS),
          resolvedAt: new Date(now - 140 * MINUTE_MS),
        },
        // 3. payments-api | SEV-2 | investigating | 40m/240m left (16.7%) -> atRiskActive
        {
          incidentKey: 'INC-103',
          service: 'payments-api',
          severity: 'SEV-2',
          status: 'investigating',
          createdAt: new Date(now - 200 * MINUTE_MS),
          acknowledgedAt: new Date(now - 195 * MINUTE_MS),
          resolvedAt: null,
        },
        // 4. session-cache | SEV-2 | mitigated | 300m > 240m -> breachedActive
        {
          incidentKey: 'INC-104',
          service: 'session-cache',
          severity: 'SEV-2',
          status: 'mitigated',
          createdAt: new Date(now - 300 * MINUTE_MS),
          acknowledgedAt: new Date(now - 290 * MINUTE_MS),
          resolvedAt: null,
        },
        // 5. session-cache | SEV-3 | resolved | MTTR=1500m > 1440m -> breached_resolved
        {
          incidentKey: 'INC-105',
          service: 'session-cache',
          severity: 'SEV-3',
          status: 'resolved',
          createdAt: new Date(now - 1600 * MINUTE_MS),
          acknowledgedAt: new Date(now - 1580 * MINUTE_MS),
          resolvedAt: new Date(now - 100 * MINUTE_MS),
        },
        // 6. edge-ingress | SEV-3 | open | 10m/120m -> on_track
        {
          incidentKey: 'INC-106',
          service: 'edge-ingress',
          severity: 'SEV-3',
          status: 'open',
          createdAt: new Date(now - 10 * MINUTE_MS),
          acknowledgedAt: null,
          resolvedAt: null,
        },
        // 7. edge-ingress | SEV-4 | resolved | MTTR=90m <= 4320m -> met
        {
          incidentKey: 'INC-107',
          service: 'edge-ingress',
          severity: 'SEV-4',
          status: 'resolved',
          createdAt: new Date(now - 120 * MINUTE_MS),
          acknowledgedAt: new Date(now - 110 * MINUTE_MS),
          resolvedAt: new Date(now - 30 * MINUTE_MS),
        },
        // 8. notifications-worker | SEV-4 | investigating -> on_track
        {
          incidentKey: 'INC-108',
          service: 'notifications-worker',
          severity: 'SEV-4',
          status: 'investigating',
          createdAt: new Date(now - 10 * MINUTE_MS),
          acknowledgedAt: new Date(now - 5 * MINUTE_MS),
          resolvedAt: null,
        },
        // 9. billing-worker | SEV-3 | open -> on_track
        {
          incidentKey: 'INC-109',
          service: 'billing-worker',
          severity: 'SEV-3',
          status: 'open',
          createdAt: new Date(now - 15 * MINUTE_MS),
          acknowledgedAt: null,
          resolvedAt: null,
        },
        // 10. auth-gateway | SEV-2 | investigating -> on_track
        {
          incidentKey: 'INC-110',
          service: 'auth-gateway',
          severity: 'SEV-2',
          status: 'investigating',
          createdAt: new Date(now - 10 * MINUTE_MS),
          acknowledgedAt: new Date(now - 5 * MINUTE_MS),
          resolvedAt: null,
        },
      ];

      await Incident.insertMany(
        fixtures.map((item) => ({
          ...item,
          title: `Analytics incident ${item.incidentKey}`,
          description: `Automated analytics fixture for ${item.service}`,
          environment: 'production',
          reporter: reporterId,
          slaTargets: computeSlaTargets(item.severity, item.createdAt),
        })),
      );

      const res = await request(app)
        .get('/api/analytics/summary')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.totals).toEqual({
        all: 10,
        active: 7,
        resolved: 3,
        breachedActive: 2,
        atRiskActive: 1,
      });
      // 2 of 3 resolved incidents met SLA -> 66.7%
      expect(res.body.slaComplianceRate).toBe(66.7);
      // (60 + 1500 + 90) / 3 = 550
      expect(res.body.avgMttrMinutes).toBe(550);
      expect(res.body.bySeverity).toEqual({
        'SEV-1': 2,
        'SEV-2': 3,
        'SEV-3': 3,
        'SEV-4': 2,
      });
      expect(res.body.byStatus).toEqual({
        open: 3,
        investigating: 3,
        mitigated: 1,
        resolved: 3,
      });
      expect(res.body.topServices).toEqual([
        { service: 'payments-api', total: 3, active: 2, breached: 1 },
        { service: 'edge-ingress', total: 2, active: 1, breached: 0 },
        { service: 'session-cache', total: 2, active: 1, breached: 2 },
        { service: 'auth-gateway', total: 1, active: 1, breached: 0 },
        { service: 'billing-worker', total: 1, active: 1, breached: 0 },
      ]);
    });
  });
});
