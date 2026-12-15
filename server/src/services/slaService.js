/**
 * SLA acknowledgement and resolution windows in minutes by incident severity.
 */
export const SLA_WINDOWS_MINUTES = {
  'SEV-1': { ackMinutes: 15, resolveMinutes: 120 },
  'SEV-2': { ackMinutes: 30, resolveMinutes: 240 },
  'SEV-3': { ackMinutes: 120, resolveMinutes: 1440 },
  'SEV-4': { ackMinutes: 480, resolveMinutes: 4320 },
};

/**
 * Allowed lifecycle status transitions for incidents.
 */
export const ALLOWED_TRANSITIONS = {
  open: ['investigating', 'mitigated', 'resolved'],
  investigating: ['open', 'mitigated', 'resolved'],
  mitigated: ['investigating', 'resolved'],
  resolved: ['investigating'],
};

const AT_RISK_REMAINING_RATIO = 0.25;

/**
 * Check whether transitioning from fromStatus to toStatus is permitted.
 */
export function isValidTransition(fromStatus, toStatus) {
  if (fromStatus === toStatus) {
    return true;
  }
  const allowed = ALLOWED_TRANSITIONS[fromStatus] || [];
  return allowed.includes(toStatus);
}

/**
 * Compute SLA target deadlines from severity and incident creation timestamp.
 */
export function computeSlaTargets(severity, createdAt = new Date()) {
  const window = SLA_WINDOWS_MINUTES[severity];
  if (!window) {
    throw new Error(`Unsupported severity: ${severity}`);
  }
  const baseMs = new Date(createdAt).getTime();
  return {
    ackMinutes: window.ackMinutes,
    resolveMinutes: window.resolveMinutes,
    ackDueAt: new Date(baseMs + window.ackMinutes * 60_000),
    resolveDueAt: new Date(baseMs + window.resolveMinutes * 60_000),
  };
}

/**
 * Evaluate current or completed SLA state for an incident against a reference time.
 * Returns one of: 'on_track' | 'at_risk' | 'breached' | 'met' | 'breached_resolved'.
 */
export function evaluateSla(incident, now = new Date()) {
  const nowMs = new Date(now).getTime();
  const createdMs = incident.createdAt ? new Date(incident.createdAt).getTime() : nowMs;
  const targets =
    incident.slaTargets?.ackDueAt && incident.slaTargets?.resolveDueAt
      ? incident.slaTargets
      : computeSlaTargets(incident.severity, new Date(createdMs));

  const ackDueMs = new Date(targets.ackDueAt).getTime();
  const resolveDueMs = new Date(targets.resolveDueAt).getTime();
  const ackAtMs = incident.acknowledgedAt ? new Date(incident.acknowledgedAt).getTime() : null;
  const resolvedAtMs = incident.resolvedAt ? new Date(incident.resolvedAt).getTime() : null;

  const fallbackWindow = SLA_WINDOWS_MINUTES[incident.severity] || SLA_WINDOWS_MINUTES['SEV-3'];
  const ackWindowMs = (targets.ackMinutes || fallbackWindow.ackMinutes) * 60_000;
  const resolveWindowMs = (targets.resolveMinutes || fallbackWindow.resolveMinutes) * 60_000;

  if (incident.status === 'resolved') {
    const effectiveResolvedMs = resolvedAtMs ?? nowMs;
    const resolveBreached = effectiveResolvedMs > resolveDueMs;
    const ackBreached = ackAtMs !== null ? ackAtMs > ackDueMs : false;
    const slaStatus = resolveBreached ? 'breached_resolved' : 'met';
    const remainingMs = Math.round(resolveDueMs - effectiveResolvedMs);
    const mttrMinutes = Math.max(0, Math.round((effectiveResolvedMs - createdMs) / 60_000));
    const percentElapsed = Math.max(
      0,
      Math.round(((effectiveResolvedMs - createdMs) / resolveWindowMs) * 100),
    );

    return {
      slaStatus,
      status: slaStatus,
      activeTarget: 'completed',
      dueAt: new Date(resolveDueMs).toISOString(),
      ackDueAt: new Date(ackDueMs).toISOString(),
      resolveDueAt: new Date(resolveDueMs).toISOString(),
      remainingMs,
      overageMs: remainingMs < 0 ? Math.abs(remainingMs) : 0,
      ackRemainingMs: Math.round(ackDueMs - (ackAtMs ?? effectiveResolvedMs)),
      resolveRemainingMs: remainingMs,
      ackBreached,
      resolveBreached,
      isBreached: resolveBreached,
      percentElapsed,
      mttrMinutes,
    };
  }

  const awaitingAck = incident.status === 'open' && ackAtMs === null;
  const activeDueMs = awaitingAck ? ackDueMs : resolveDueMs;
  const activeWindowMs = awaitingAck ? ackWindowMs : resolveWindowMs;
  const remainingMs = activeDueMs - nowMs;

  const ackBreached = ackAtMs !== null ? ackAtMs > ackDueMs : awaitingAck && nowMs > ackDueMs;
  const resolveBreached = nowMs > resolveDueMs;

  let slaStatus = 'on_track';
  if (resolveBreached || (awaitingAck && nowMs > ackDueMs)) {
    slaStatus = 'breached';
  } else if (remainingMs / activeWindowMs <= AT_RISK_REMAINING_RATIO) {
    slaStatus = 'at_risk';
  }

  const percentElapsed = Math.max(
    0,
    Math.round(((activeWindowMs - remainingMs) / activeWindowMs) * 100),
  );

  return {
    slaStatus,
    status: slaStatus,
    activeTarget: awaitingAck ? 'ack' : 'resolve',
    dueAt: new Date(activeDueMs).toISOString(),
    ackDueAt: new Date(ackDueMs).toISOString(),
    resolveDueAt: new Date(resolveDueMs).toISOString(),
    remainingMs: Math.round(remainingMs),
    overageMs: remainingMs < 0 ? Math.abs(Math.round(remainingMs)) : 0,
    ackRemainingMs: Math.round(ackAtMs !== null ? ackDueMs - ackAtMs : ackDueMs - nowMs),
    resolveRemainingMs: Math.round(resolveDueMs - nowMs),
    ackBreached,
    resolveBreached,
    isBreached: slaStatus === 'breached',
    percentElapsed,
    mttrMinutes: null,
  };
}
