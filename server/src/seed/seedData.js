import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { connectDb, disconnectDb } from '../config/db.js';
import { env } from '../config/env.js';
import { Incident } from '../models/Incident.js';
import { IncidentEvent } from '../models/IncidentEvent.js';
import { Runbook } from '../models/Runbook.js';
import { User } from '../models/User.js';
import { computeSlaTargets } from '../services/slaService.js';

const MINUTE_MS = 60_000;

async function upsertUser({ name, email, password, role }) {
  const passwordHash = await bcrypt.hash(password, 10);
  return User.findOneAndUpdate(
    { email },
    { $set: { name, email, passwordHash, role } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}

async function upsertRunbook(data, authorId) {
  return Runbook.findOneAndUpdate(
    { title: data.title },
    {
      $set: {
        ...data,
        createdBy: authorId,
        updatedBy: authorId,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}

/**
 * Idempotently seed OpsPulse users, cloud runbooks, realistic incidents across SEV-1..4
 * and all SLA states, plus chronological incident timeline events.
 */
export async function seedDatabase() {
  const demoUser = await upsertUser({
    name: 'Alex Rivera',
    email: 'demo@opspulse.dev',
    password: 'DemoPass123!',
    role: 'engineer',
  });

  const oncallUser = await upsertUser({
    name: 'Maya Chen',
    email: 'oncall@opspulse.dev',
    password: 'OncallPass123!',
    role: 'lead',
  });

  const runbookDefinitions = [
    {
      title: 'Redis Cluster Failover & Connection Storm Recovery',
      service: 'session-cache',
      severityScope: 'SEV-1',
      summary:
        'Rapid mitigation workflow when primary Redis shard saturates CPU, evicts keys, or rejects client connections.',
      markdownBody:
        '## Detection Signals\n- `redis_connected_clients` > 85% maxclients\n- Spike in `auth-gateway` 503 responses\n\n## Recovery Strategy\nVerify replication health before promoting a read replica, then roll stateless pods to reset stale connection pools.',
      checklist: [
        {
          stepOrder: 1,
          title: 'Check shard replication lag and memory saturation',
          command: 'redis-cli -h session-cache.internal INFO replication',
        },
        {
          stepOrder: 2,
          title: 'Inspect top client connections for connection leaks',
          command: 'redis-cli -h session-cache.internal CLIENT LIST | head -n 30',
        },
        {
          stepOrder: 3,
          title: 'Trigger controlled failover if primary is unresponsive',
          command:
            'aws elasticache failover-global-replication-group --global-replication-group-id opspulse-sessions',
        },
        {
          stepOrder: 4,
          title: 'Roll auth-gateway pods to drain stale TCP sockets',
          command: 'kubectl rollout restart deployment/auth-gateway -n prod',
        },
      ],
      tags: ['redis', 'cache', 'failover', 'sev-1'],
    },
    {
      title: 'PostgreSQL Primary Connection Pool Exhaustion',
      service: 'payments-api',
      severityScope: 'SEV-1',
      summary:
        'Isolate blocking transactions, terminate idle-in-transaction sessions, and rebalance PgBouncer pools.',
      markdownBody:
        '## Detection Signals\n- PgBouncer `cl_waiting` queue growing rapidly\n- Checkout settlement p99 latency > 4s\n\n## Recovery Strategy\nIdentify long-running locks first. Never blindly restart primary PostgreSQL under heavy write load.',
      checklist: [
        {
          stepOrder: 1,
          title: 'Check active PgBouncer pool saturation',
          command: 'psql -h pgbouncer.internal -p 6432 -U ops pgbouncer -c "SHOW POOLS;"',
        },
        {
          stepOrder: 2,
          title: 'Find idle-in-transaction queries holding row locks',
          command:
            'psql -h pg-primary.internal -d payments -c "SELECT pid, state, now() - query_start AS duration, left(query, 80) FROM pg_stat_activity WHERE state != \'idle\' ORDER BY duration DESC LIMIT 15;"',
        },
        {
          stepOrder: 3,
          title: 'Scale payments-api HPA floor if connection pool headroom exists',
          command: 'kubectl scale deployment/payments-api --replicas=12 -n prod',
        },
      ],
      tags: ['postgres', 'pgbouncer', 'database', 'payments'],
    },
    {
      title: 'Kubernetes Ingress 502 Bad Gateway Spike',
      service: 'edge-ingress',
      severityScope: 'SEV-2',
      summary:
        'Diagnose upstream pod readiness failures, OOMKills, and keepalive race conditions on NGINX ingress.',
      markdownBody:
        '## Detection Signals\n- Edge 502 error ratio > 2%\n- Upstream endpoint churn in `ingress-nginx-controller` logs\n\n## Recovery Strategy\nCorrelate pod restart timestamps with ingress upstream timeouts and verify readiness probe grace periods.',
      checklist: [
        {
          stepOrder: 1,
          title: 'Inspect recent pod OOMKills or crash loops',
          command: 'kubectl get pods -n prod --sort-by=.status.containerStatuses[0].restartCount',
        },
        {
          stepOrder: 2,
          title: 'Tail ingress controller upstream errors',
          command: 'kubectl logs -n ingress-nginx -l app.kubernetes.io/name=ingress-nginx --tail=100',
        },
        {
          stepOrder: 3,
          title: 'Verify active endpoints behind target service',
          command: 'kubectl get endpoints -n prod',
        },
      ],
      tags: ['kubernetes', 'ingress', 'nginx', 'networking'],
    },
    {
      title: 'Kafka Consumer Lag & Dead-Letter Replay',
      service: 'notifications-worker',
      severityScope: 'SEV-3',
      summary:
        'Safely scale notification worker consumers and replay dead-letter topics without duplicate customer emails.',
      markdownBody:
        '## Detection Signals\n- Consumer group lag > 25,000 messages for > 10m\n- DLQ publish rate rising\n\n## Recovery Strategy\nConfirm downstream SMTP/webhook provider status before scaling consumers to avoid amplifying rate-limit errors.',
      checklist: [
        {
          stepOrder: 1,
          title: 'Describe consumer group partition lag',
          command:
            'kafka-consumer-groups.sh --bootstrap-server kafka.internal:9092 --describe --group notifications-cg',
        },
        {
          stepOrder: 2,
          title: 'Inspect sample payload from dead-letter topic',
          command:
            'kafka-console-consumer.sh --bootstrap-server kafka.internal:9092 --topic notifications.dlq --max-messages 5',
        },
        {
          stepOrder: 3,
          title: 'Scale notifications-worker deployment to drain backlog',
          command: 'kubectl scale deployment/notifications-worker --replicas=8 -n prod',
        },
      ],
      tags: ['kafka', 'messaging', 'dlq', 'notifications'],
    },
  ];

  const runbooks = [];
  for (const rb of runbookDefinitions) {
    const saved = await upsertRunbook(rb, oncallUser._id);
    runbooks.push(saved);
  }

  const [redisRunbook, postgresRunbook, ingressRunbook, kafkaRunbook] = runbooks;
  const now = Date.now();

  const incidentSpecs = [
    {
      incidentKey: 'INC-101',
      title: 'Primary Redis cluster node eviction causing 5xx auth failures',
      description:
        'Session cache shard-02 hit maxmemory limit after deployment of new token payload schema, triggering cascading 503 responses across auth-gateway.',
      service: 'session-cache',
      environment: 'production',
      severity: 'SEV-1',
      status: 'investigating',
      assignee: oncallUser._id,
      reporter: demoUser._id,
      linkedRunbook: redisRunbook._id,
      createdAt: new Date(now - 140 * MINUTE_MS),
      acknowledgedAt: new Date(now - 128 * MINUTE_MS),
      mitigatedAt: null,
      resolvedAt: null,
      resolutionSummary: '',
      events: [
        {
          offsetMin: 0,
          actor: demoUser._id,
          eventType: 'created',
          message: 'Incident INC-101 opened (SEV-1) for session-cache',
          metadata: { severity: 'SEV-1', service: 'session-cache' },
        },
        {
          offsetMin: 4,
          actor: demoUser._id,
          eventType: 'assigned',
          message: `Assigned to ${oncallUser.name}`,
          metadata: { assigneeId: oncallUser._id.toString() },
        },
        {
          offsetMin: 8,
          actor: oncallUser._id,
          eventType: 'runbook_linked',
          message: `Linked runbook: ${redisRunbook.title}`,
          metadata: { runbookId: redisRunbook._id.toString() },
        },
        {
          offsetMin: 12,
          actor: oncallUser._id,
          eventType: 'status_changed',
          message: 'Status changed from open to investigating',
          metadata: { from: 'open', to: 'investigating' },
        },
        {
          offsetMin: 65,
          actor: oncallUser._id,
          eventType: 'note_added',
          message: 'Confirmed memory fragmentation on shard-02; preparing failover to replica-02b.',
          metadata: {},
        },
      ],
    },
    {
      incidentKey: 'INC-102',
      title: 'PgBouncer pool saturation blocking checkout settlements',
      description:
        'Waiting client queue spiked above 180 connections on payments-api primary pool following batch reconciliation job.',
      service: 'payments-api',
      environment: 'production',
      severity: 'SEV-1',
      status: 'open',
      assignee: null,
      reporter: oncallUser._id,
      linkedRunbook: postgresRunbook._id,
      createdAt: new Date(now - 12 * MINUTE_MS),
      acknowledgedAt: null,
      mitigatedAt: null,
      resolvedAt: null,
      resolutionSummary: '',
      events: [
        {
          offsetMin: 0,
          actor: oncallUser._id,
          eventType: 'created',
          message: 'Incident INC-102 opened (SEV-1) for payments-api',
          metadata: { severity: 'SEV-1', service: 'payments-api' },
        },
        {
          offsetMin: 2,
          actor: oncallUser._id,
          eventType: 'runbook_linked',
          message: `Linked runbook: ${postgresRunbook.title}`,
          metadata: { runbookId: postgresRunbook._id.toString() },
        },
      ],
    },
    {
      incidentKey: 'INC-103',
      title: 'Elevated 502 gateway errors on eu-west edge ingress',
      description:
        'NGINX ingress controllers in eu-west-1 reporting intermittent upstream premature closed connections during autoscaling.',
      service: 'edge-ingress',
      environment: 'production',
      severity: 'SEV-2',
      status: 'investigating',
      assignee: demoUser._id,
      reporter: oncallUser._id,
      linkedRunbook: ingressRunbook._id,
      createdAt: new Date(now - 200 * MINUTE_MS),
      acknowledgedAt: new Date(now - 188 * MINUTE_MS),
      mitigatedAt: null,
      resolvedAt: null,
      resolutionSummary: '',
      events: [
        {
          offsetMin: 0,
          actor: oncallUser._id,
          eventType: 'created',
          message: 'Incident INC-103 opened (SEV-2) for edge-ingress',
          metadata: { severity: 'SEV-2', service: 'edge-ingress' },
        },
        {
          offsetMin: 6,
          actor: oncallUser._id,
          eventType: 'assigned',
          message: `Assigned to ${demoUser.name}`,
          metadata: { assigneeId: demoUser._id.toString() },
        },
        {
          offsetMin: 12,
          actor: demoUser._id,
          eventType: 'status_changed',
          message: 'Status changed from open to investigating',
          metadata: { from: 'open', to: 'investigating' },
        },
        {
          offsetMin: 90,
          actor: demoUser._id,
          eventType: 'note_added',
          message: 'Correlated 502 bursts with SIGTERM pod drain before ALB deregistration.',
          metadata: {},
        },
      ],
    },
    {
      incidentKey: 'INC-104',
      title: 'TLS handshake latency spike on API gateway nodes',
      description:
        'OCSP stapling cache miss caused p95 TLS handshake duration to climb from 18ms to 420ms on public API endpoints.',
      service: 'edge-ingress',
      environment: 'production',
      severity: 'SEV-2',
      status: 'mitigated',
      assignee: demoUser._id,
      reporter: demoUser._id,
      linkedRunbook: ingressRunbook._id,
      createdAt: new Date(now - 75 * MINUTE_MS),
      acknowledgedAt: new Date(now - 65 * MINUTE_MS),
      mitigatedAt: new Date(now - 20 * MINUTE_MS),
      resolvedAt: null,
      resolutionSummary: '',
      events: [
        {
          offsetMin: 0,
          actor: demoUser._id,
          eventType: 'created',
          message: 'Incident INC-104 opened (SEV-2) for edge-ingress',
          metadata: { severity: 'SEV-2', service: 'edge-ingress' },
        },
        {
          offsetMin: 10,
          actor: demoUser._id,
          eventType: 'status_changed',
          message: 'Status changed from open to investigating',
          metadata: { from: 'open', to: 'investigating' },
        },
        {
          offsetMin: 55,
          actor: demoUser._id,
          eventType: 'status_changed',
          message: 'Status changed from investigating to mitigated',
          metadata: { from: 'investigating', to: 'mitigated' },
        },
        {
          offsetMin: 58,
          actor: demoUser._id,
          eventType: 'note_added',
          message: 'Enabled local OCSP responder cache warmup; monitoring handshake p95.',
          metadata: {},
        },
      ],
    },
    {
      incidentKey: 'INC-105',
      title: 'Webhook delivery consumer lag exceeding 45k messages',
      description:
        'notifications-worker consumer group falling behind due to downstream partner endpoint throttling.',
      service: 'notifications-worker',
      environment: 'production',
      severity: 'SEV-3',
      status: 'open',
      assignee: oncallUser._id,
      reporter: demoUser._id,
      linkedRunbook: kafkaRunbook._id,
      createdAt: new Date(now - 35 * MINUTE_MS),
      acknowledgedAt: null,
      mitigatedAt: null,
      resolvedAt: null,
      resolutionSummary: '',
      events: [
        {
          offsetMin: 0,
          actor: demoUser._id,
          eventType: 'created',
          message: 'Incident INC-105 opened (SEV-3) for notifications-worker',
          metadata: { severity: 'SEV-3', service: 'notifications-worker' },
        },
        {
          offsetMin: 5,
          actor: demoUser._id,
          eventType: 'assigned',
          message: `Assigned to ${oncallUser.name}`,
          metadata: { assigneeId: oncallUser._id.toString() },
        },
        {
          offsetMin: 9,
          actor: demoUser._id,
          eventType: 'runbook_linked',
          message: `Linked runbook: ${kafkaRunbook.title}`,
          metadata: { runbookId: kafkaRunbook._id.toString() },
        },
      ],
    },
    {
      incidentKey: 'INC-106',
      title: 'Read-replica replication lag causing stale billing snapshots',
      description:
        'PostgreSQL read replica fell 190 seconds behind primary, serving outdated invoice status on customer dashboard.',
      service: 'payments-api',
      environment: 'production',
      severity: 'SEV-1',
      status: 'resolved',
      assignee: oncallUser._id,
      reporter: demoUser._id,
      linkedRunbook: postgresRunbook._id,
      createdAt: new Date(now - 300 * MINUTE_MS),
      acknowledgedAt: new Date(now - 292 * MINUTE_MS),
      mitigatedAt: new Date(now - 255 * MINUTE_MS),
      resolvedAt: new Date(now - 230 * MINUTE_MS),
      resolutionSummary:
        'Terminated blocking analytics query on replica-02 and verified WAL replay lag dropped under 500ms.',
      events: [
        {
          offsetMin: 0,
          actor: demoUser._id,
          eventType: 'created',
          message: 'Incident INC-106 opened (SEV-1) for payments-api',
          metadata: { severity: 'SEV-1', service: 'payments-api' },
        },
        {
          offsetMin: 8,
          actor: oncallUser._id,
          eventType: 'status_changed',
          message: 'Status changed from open to investigating',
          metadata: { from: 'open', to: 'investigating' },
        },
        {
          offsetMin: 45,
          actor: oncallUser._id,
          eventType: 'note_added',
          message: 'Identified hot_standby_feedback conflict from overnight reporting query.',
          metadata: {},
        },
        {
          offsetMin: 70,
          actor: oncallUser._id,
          eventType: 'status_changed',
          message: 'Status changed from investigating to resolved',
          metadata: { from: 'investigating', to: 'resolved' },
        },
      ],
    },
    {
      incidentKey: 'INC-107',
      title: 'Memory leak in async PDF invoice generator worker',
      description:
        'billing-worker pods in staging restarted repeatedly after heap growth during bulk monthly statement exports.',
      service: 'billing-worker',
      environment: 'staging',
      severity: 'SEV-2',
      status: 'resolved',
      assignee: demoUser._id,
      reporter: oncallUser._id,
      linkedRunbook: null,
      createdAt: new Date(now - 600 * MINUTE_MS),
      acknowledgedAt: new Date(now - 580 * MINUTE_MS),
      mitigatedAt: new Date(now - 340 * MINUTE_MS),
      resolvedAt: new Date(now - 310 * MINUTE_MS),
      resolutionSummary:
        'Released buffer references after stream flush and raised worker memory limit to 2GiB.',
      events: [
        {
          offsetMin: 0,
          actor: oncallUser._id,
          eventType: 'created',
          message: 'Incident INC-107 opened (SEV-2) for billing-worker',
          metadata: { severity: 'SEV-2', service: 'billing-worker' },
        },
        {
          offsetMin: 20,
          actor: demoUser._id,
          eventType: 'status_changed',
          message: 'Status changed from open to investigating',
          metadata: { from: 'open', to: 'investigating' },
        },
        {
          offsetMin: 290,
          actor: demoUser._id,
          eventType: 'status_changed',
          message: 'Status changed from investigating to resolved',
          metadata: { from: 'investigating', to: 'resolved' },
        },
      ],
    },
    {
      incidentKey: 'INC-108',
      title: 'Prometheus scrape timeout on dev telemetry metrics endpoint',
      description:
        'High cardinality debug labels on dev cluster caused periodic 10s scrape timeouts for telemetry-collector.',
      service: 'telemetry-collector',
      environment: 'dev',
      severity: 'SEV-4',
      status: 'resolved',
      assignee: demoUser._id,
      reporter: demoUser._id,
      linkedRunbook: null,
      createdAt: new Date(now - 900 * MINUTE_MS),
      acknowledgedAt: new Date(now - 840 * MINUTE_MS),
      mitigatedAt: null,
      resolvedAt: new Date(now - 720 * MINUTE_MS),
      resolutionSummary:
        'Dropped unbounded request_id metric label and raised scrape_timeout to 15s in dev.',
      events: [
        {
          offsetMin: 0,
          actor: demoUser._id,
          eventType: 'created',
          message: 'Incident INC-108 opened (SEV-4) for telemetry-collector',
          metadata: { severity: 'SEV-4', service: 'telemetry-collector' },
        },
        {
          offsetMin: 180,
          actor: demoUser._id,
          eventType: 'status_changed',
          message: 'Status changed from open to resolved',
          metadata: { from: 'open', to: 'resolved' },
        },
      ],
    },
  ];

  const seedKeys = incidentSpecs.map((item) => item.incidentKey);
  const existingIncidents = await Incident.find({ incidentKey: { $in: seedKeys } }).select('_id');
  const existingIds = existingIncidents.map((doc) => doc._id);
  if (existingIds.length > 0) {
    await IncidentEvent.deleteMany({ incident: { $in: existingIds } });
    await Incident.deleteMany({ _id: { $in: existingIds } });
  }

  let totalEvents = 0;
  for (const spec of incidentSpecs) {
    const { events, ...incidentData } = spec;
    const slaTargets = computeSlaTargets(incidentData.severity, incidentData.createdAt);
    const createdIncident = await Incident.create({
      ...incidentData,
      slaTargets,
      updatedAt: incidentData.resolvedAt || incidentData.mitigatedAt || incidentData.createdAt,
    });

    const eventDocs = events.map((ev) => ({
      incident: createdIncident._id,
      actor: ev.actor,
      eventType: ev.eventType,
      message: ev.message,
      metadata: ev.metadata,
      createdAt: new Date(incidentData.createdAt.getTime() + ev.offsetMin * MINUTE_MS),
    }));

    await IncidentEvent.insertMany(eventDocs);
    totalEvents += eventDocs.length;
  }

  return {
    users: 2,
    runbooks: runbooks.length,
    incidents: incidentSpecs.length,
    events: totalEvents,
  };
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  connectDb(env.mongodbUri)
    .then(async () => {
      const result = await seedDatabase();
      console.log('OpsPulse seed complete:', result);
      await disconnectDb();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('OpsPulse seed failed:', err);
      await disconnectDb();
      process.exit(1);
    });
}
