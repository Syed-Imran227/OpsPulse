import { describe, expect, it } from 'vitest';
import {
  ALLOWED_TRANSITIONS,
  SLA_WINDOWS_MINUTES,
  computeSlaTargets,
  evaluateSla,
  isValidTransition,
} from '../services/slaService.js';

const MINUTE_MS = 60_000;

function makeIncident(overrides = {}) {
  const createdAt = overrides.createdAt ?? new Date('2026-01-01T00:00:00.000Z');
  const severity = overrides.severity ?? 'SEV-1';
  return {
    severity,
    status: 'open',
    createdAt,
    slaTargets: computeSlaTargets(severity, createdAt),
    acknowledgedAt: null,
    mitigatedAt: null,
    resolvedAt: null,
    ...overrides,
  };
}

describe('slaService', () => {
  describe('SLA_WINDOWS_MINUTES & computeSlaTargets', () => {
    it.each([
      ['SEV-1', 15, 120],
      ['SEV-2', 30, 240],
      ['SEV-3', 120, 1440],
      ['SEV-4', 480, 4320],
    ])('defines exact SLA windows and targets for %s', (severity, ackMinutes, resolveMinutes) => {
      expect(SLA_WINDOWS_MINUTES[severity]).toEqual({ ackMinutes, resolveMinutes });

      const createdAt = new Date('2026-02-01T10:00:00.000Z');
      const targets = computeSlaTargets(severity, createdAt);

      expect(targets.ackMinutes).toBe(ackMinutes);
      expect(targets.resolveMinutes).toBe(resolveMinutes);
      expect(targets.ackDueAt.getTime()).toBe(createdAt.getTime() + ackMinutes * MINUTE_MS);
      expect(targets.resolveDueAt.getTime()).toBe(
        createdAt.getTime() + resolveMinutes * MINUTE_MS,
      );
    });

    it('throws for an unsupported severity', () => {
      expect(() => computeSlaTargets('SEV-9')).toThrow('Unsupported severity: SEV-9');
    });
  });

  describe('ALLOWED_TRANSITIONS & isValidTransition', () => {
    it('matches expected lifecycle transition map', () => {
      expect(ALLOWED_TRANSITIONS).toEqual({
        open: ['investigating', 'mitigated', 'resolved'],
        investigating: ['open', 'mitigated', 'resolved'],
        mitigated: ['investigating', 'resolved'],
        resolved: ['investigating'],
      });
    });

    it('allows same-status no-op transitions and configured valid transitions', () => {
      for (const status of Object.keys(ALLOWED_TRANSITIONS)) {
        expect(isValidTransition(status, status)).toBe(true);
        for (const nextStatus of ALLOWED_TRANSITIONS[status]) {
          expect(isValidTransition(status, nextStatus)).toBe(true);
        }
      }
    });

    it('rejects disallowed lifecycle transitions and unknown source statuses', () => {
      expect(isValidTransition('mitigated', 'open')).toBe(false);
      expect(isValidTransition('resolved', 'open')).toBe(false);
      expect(isValidTransition('resolved', 'mitigated')).toBe(false);
      expect(isValidTransition('unknown', 'open')).toBe(false);
    });
  });

  describe('evaluateSla', () => {
    it('returns on_track for an open unacknowledged incident above 25% ack window', () => {
      const createdAt = new Date('2026-01-01T00:00:00.000Z');
      // SEV-1 ack window = 15m. At +5m, 10m remain (66.7% remaining)
      const incident = makeIncident({ severity: 'SEV-1', status: 'open', createdAt });
      const now = new Date(createdAt.getTime() + 5 * MINUTE_MS);

      const res = evaluateSla(incident, now);

      expect(res.slaStatus).toBe('on_track');
      expect(res.status).toBe('on_track');
      expect(res.activeTarget).toBe('ack');
      expect(res.remainingMs).toBe(10 * MINUTE_MS);
      expect(res.overageMs).toBe(0);
      expect(res.ackBreached).toBe(false);
      expect(res.resolveBreached).toBe(false);
      expect(res.isBreached).toBe(false);
      expect(res.mttrMinutes).toBeNull();
    });

    it('returns on_track for an acknowledged investigating incident above 25% resolve window', () => {
      const createdAt = new Date('2026-01-01T00:00:00.000Z');
      // SEV-2 resolve window = 240m. At +60m, 180m remain (75% remaining)
      const incident = makeIncident({
        severity: 'SEV-2',
        status: 'investigating',
        createdAt,
        acknowledgedAt: new Date(createdAt.getTime() + 10 * MINUTE_MS),
      });
      const now = new Date(createdAt.getTime() + 60 * MINUTE_MS);

      const res = evaluateSla(incident, now);

      expect(res.slaStatus).toBe('on_track');
      expect(res.activeTarget).toBe('resolve');
      expect(res.remainingMs).toBe(180 * MINUTE_MS);
      expect(res.ackBreached).toBe(false);
      expect(res.resolveBreached).toBe(false);
      expect(res.isBreached).toBe(false);
    });

    it('returns at_risk when remaining time is <= 25% of the active ack window', () => {
      const createdAt = new Date('2026-01-01T00:00:00.000Z');
      // SEV-3 ack window = 120m. Exact 25% remaining = 30m remaining (at +90m)
      const incident = makeIncident({ severity: 'SEV-3', status: 'open', createdAt });

      const atExactBoundary = evaluateSla(incident, new Date(createdAt.getTime() + 90 * MINUTE_MS));
      expect(atExactBoundary.slaStatus).toBe('at_risk');
      expect(atExactBoundary.activeTarget).toBe('ack');
      expect(atExactBoundary.remainingMs).toBe(30 * MINUTE_MS);
      expect(atExactBoundary.percentElapsed).toBe(75);
      expect(atExactBoundary.isBreached).toBe(false);

      // Just above 25% remaining (31m remaining at +89m) must still be on_track
      const justBeforeAtRisk = evaluateSla(incident, new Date(createdAt.getTime() + 89 * MINUTE_MS));
      expect(justBeforeAtRisk.slaStatus).toBe('on_track');
    });

    it('returns at_risk when remaining time is <= 25% of the active resolve window', () => {
      const createdAt = new Date('2026-01-01T00:00:00.000Z');
      // SEV-1 resolve window = 120m. 25% remaining = 30m remaining (at +90m), 10% = 12m (at +108m)
      const incident = makeIncident({
        severity: 'SEV-1',
        status: 'investigating',
        createdAt,
        acknowledgedAt: new Date(createdAt.getTime() + 5 * MINUTE_MS),
      });

      const atExact25 = evaluateSla(incident, new Date(createdAt.getTime() + 90 * MINUTE_MS));
      expect(atExact25.slaStatus).toBe('at_risk');
      expect(atExact25.activeTarget).toBe('resolve');
      expect(atExact25.percentElapsed).toBe(75);

      const below25 = evaluateSla(incident, new Date(createdAt.getTime() + 108 * MINUTE_MS));
      expect(below25.slaStatus).toBe('at_risk');
      expect(below25.remainingMs).toBe(12 * MINUTE_MS);
      expect(below25.isBreached).toBe(false);
    });

    it('returns breached when an open unacknowledged incident passes ackDueAt', () => {
      const createdAt = new Date('2026-01-01T00:00:00.000Z');
      // SEV-1 ackDueAt = +15m, resolveDueAt = +120m. Evaluate at +25m (ack breached, resolve not yet)
      const incident = makeIncident({ severity: 'SEV-1', status: 'open', createdAt });
      const now = new Date(createdAt.getTime() + 25 * MINUTE_MS);

      const res = evaluateSla(incident, now);

      expect(res.slaStatus).toBe('breached');
      expect(res.activeTarget).toBe('ack');
      expect(res.ackBreached).toBe(true);
      expect(res.resolveBreached).toBe(false);
      expect(res.isBreached).toBe(true);
      expect(res.remainingMs).toBe(-10 * MINUTE_MS);
      expect(res.overageMs).toBe(10 * MINUTE_MS);
      expect(res.mttrMinutes).toBeNull();
    });

    it('returns breached when an active acknowledged incident passes resolveDueAt', () => {
      const createdAt = new Date('2026-01-01T00:00:00.000Z');
      // SEV-2 resolveDueAt = +240m. Evaluate at +265m.
      const incident = makeIncident({
        severity: 'SEV-2',
        status: 'mitigated',
        createdAt,
        acknowledgedAt: new Date(createdAt.getTime() + 12 * MINUTE_MS),
        mitigatedAt: new Date(createdAt.getTime() + 200 * MINUTE_MS),
      });
      const now = new Date(createdAt.getTime() + 265 * MINUTE_MS);

      const res = evaluateSla(incident, now);

      expect(res.slaStatus).toBe('breached');
      expect(res.activeTarget).toBe('resolve');
      expect(res.ackBreached).toBe(false);
      expect(res.resolveBreached).toBe(true);
      expect(res.isBreached).toBe(true);
      expect(res.remainingMs).toBe(-25 * MINUTE_MS);
      expect(res.overageMs).toBe(25 * MINUTE_MS);
      expect(res.mttrMinutes).toBeNull();
    });

    it('returns met when resolved within resolveDueAt', () => {
      const createdAt = new Date('2026-01-01T00:00:00.000Z');
      // SEV-1 resolveDueAt = +120m. Resolved at +75m.
      const incident = makeIncident({
        severity: 'SEV-1',
        status: 'resolved',
        createdAt,
        acknowledgedAt: new Date(createdAt.getTime() + 8 * MINUTE_MS),
        resolvedAt: new Date(createdAt.getTime() + 75 * MINUTE_MS),
      });

      const res = evaluateSla(incident, new Date(createdAt.getTime() + 500 * MINUTE_MS));

      expect(res.slaStatus).toBe('met');
      expect(res.status).toBe('met');
      expect(res.activeTarget).toBe('completed');
      expect(res.ackBreached).toBe(false);
      expect(res.resolveBreached).toBe(false);
      expect(res.isBreached).toBe(false);
      expect(res.remainingMs).toBe(45 * MINUTE_MS);
      expect(res.overageMs).toBe(0);
      expect(res.mttrMinutes).toBe(75);
    });

    it('returns breached_resolved when resolved after resolveDueAt', () => {
      const createdAt = new Date('2026-01-01T00:00:00.000Z');
      // SEV-4 resolveDueAt = +4320m. Resolved at +4500m.
      const incident = makeIncident({
        severity: 'SEV-4',
        status: 'resolved',
        createdAt,
        acknowledgedAt: new Date(createdAt.getTime() + 30 * MINUTE_MS),
        resolvedAt: new Date(createdAt.getTime() + 4500 * MINUTE_MS),
      });

      const res = evaluateSla(incident, new Date(createdAt.getTime() + 5000 * MINUTE_MS));

      expect(res.slaStatus).toBe('breached_resolved');
      expect(res.status).toBe('breached_resolved');
      expect(res.activeTarget).toBe('completed');
      expect(res.ackBreached).toBe(false);
      expect(res.resolveBreached).toBe(true);
      expect(res.isBreached).toBe(true);
      expect(res.remainingMs).toBe(-180 * MINUTE_MS);
      expect(res.overageMs).toBe(180 * MINUTE_MS);
      expect(res.mttrMinutes).toBe(4500);
    });
  });
});
