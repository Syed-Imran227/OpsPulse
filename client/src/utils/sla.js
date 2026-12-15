export const SLA_WINDOWS_MINUTES = {
  'SEV-1': { ackMinutes: 15, resolveMinutes: 120 },
  'SEV-2': { ackMinutes: 30, resolveMinutes: 240 },
  'SEV-3': { ackMinutes: 120, resolveMinutes: 1440 },
  'SEV-4': { ackMinutes: 480, resolveMinutes: 4320 },
};

export const ALLOWED_TRANSITIONS = {
  open: ['investigating', 'mitigated', 'resolved'],
  investigating: ['open', 'mitigated', 'resolved'],
  mitigated: ['investigating', 'resolved'],
  resolved: ['investigating'],
};

export const SLA_STATES = {
  ON_TRACK: 'on_track',
  AT_RISK: 'at_risk',
  BREACHED: 'breached',
  MET: 'met',
  BREACHED_RESOLVED: 'breached_resolved',
};

const AT_RISK_RATIO = 0.25;

function toTimestamp(value) {
  if (!value) return null;
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isNaN(ms) ? null : ms;
  }
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Formats an absolute millisecond duration into a compact SRE countdown string.
 */
export function formatSlaDuration(ms) {
  if (ms == null || Number.isNaN(ms)) return '—';
  const totalSeconds = Math.max(0, Math.floor(Math.abs(ms) / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) {
    return `${days}d ${hours}h`;
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  if (minutes > 0) {
    return seconds > 0 && minutes < 10 ? `${minutes}m ${String(seconds).padStart(2, '0')}s` : `${minutes}m`;
  }
  return `${seconds}s`;
}

/**
 * Computes SLA targets if missing on an incident record.
 */
export function getSlaTargets(incident) {
  const severity = incident?.severity || 'SEV-3';
  const defaults = SLA_WINDOWS_MINUTES[severity] || SLA_WINDOWS_MINUTES['SEV-3'];
  const createdMs = toTimestamp(incident?.createdAt) ?? Date.now();
  const targets = incident?.slaTargets || {};
  const evalObj = incident?.slaEvaluation || {};

  const ackMinutes = targets.ackMinutes ?? defaults.ackMinutes;
  const resolveMinutes = targets.resolveMinutes ?? defaults.resolveMinutes;

  const explicitAckDue =
    targets.ackDueAt ??
    evalObj.ackDueAt ??
    (evalObj.activeTarget === 'ack' ? evalObj.dueAt : null);
  const explicitResolveDue =
    targets.resolveDueAt ??
    evalObj.resolveDueAt ??
    (evalObj.activeTarget === 'resolve' ? evalObj.dueAt : null);

  const ackDueMs = toTimestamp(explicitAckDue) ?? createdMs + ackMinutes * 60_000;
  const resolveDueMs = toTimestamp(explicitResolveDue) ?? createdMs + resolveMinutes * 60_000;

  return {
    ackMinutes,
    resolveMinutes,
    ackDueAt: new Date(ackDueMs).toISOString(),
    resolveDueAt: new Date(resolveDueMs).toISOString(),
    ackDueMs,
    resolveDueMs,
    createdMs,
  };
}

/**
 * Evaluates the SLA status of an incident using backend thresholds.
 * Tracks `ackDueAt` when `slaEvaluation.activeTarget === 'ack'` (or when an
 * incident is `open` and unacknowledged) and `resolveDueAt` otherwise.
 */
export function evaluateSla(incident, nowInput = Date.now()) {
  if (!incident) {
    return {
      status: SLA_STATES.ON_TRACK,
      activeTarget: 'resolve',
      dueAt: null,
      remainingMs: null,
      overageMs: 0,
      percentElapsed: 0,
      resolveDueAt: null,
      ackDueAt: null,
      isResolved: false,
      isBreached: false,
    };
  }

  const nowMs = typeof nowInput === 'number' ? nowInput : toTimestamp(nowInput) ?? Date.now();
  const backendEval = incident.slaEvaluation;
  const explicitStatus = backendEval?.status || backendEval?.slaStatus;
  const validExplicitStatus = Object.values(SLA_STATES).includes(explicitStatus) ? explicitStatus : null;

  const targets = getSlaTargets(incident);
  const hasExplicitAckDue = Boolean(
    incident?.slaTargets?.ackDueAt ||
      backendEval?.ackDueAt ||
      (backendEval?.activeTarget === 'ack' && backendEval?.dueAt) ||
      (incident?.createdAt && incident?.severity)
  );
  const hasExplicitResolveDue = Boolean(
    incident?.slaTargets?.resolveDueAt ||
      backendEval?.resolveDueAt ||
      (backendEval?.activeTarget === 'resolve' && backendEval?.dueAt) ||
      (incident?.createdAt && incident?.severity)
  );

  const resolveWindowMs = Math.max(
    60_000,
    incident?.createdAt ? targets.resolveDueMs - targets.createdMs : targets.resolveMinutes * 60_000
  );
  const ackWindowMs = Math.max(
    60_000,
    incident?.createdAt ? targets.ackDueMs - targets.createdMs : targets.ackMinutes * 60_000
  );

  const isResolved =
    incident.status === 'resolved' ||
    Boolean(incident.resolvedAt) ||
    validExplicitStatus === SLA_STATES.MET ||
    validExplicitStatus === SLA_STATES.BREACHED_RESOLVED;

  if (isResolved) {
    let deltaMs = null;
    if (hasExplicitResolveDue && incident.resolvedAt) {
      const resolvedMs = toTimestamp(incident.resolvedAt);
      deltaMs = resolvedMs != null ? targets.resolveDueMs - resolvedMs : null;
    } else if (typeof backendEval?.remainingMs === 'number') {
      deltaMs = backendEval.remainingMs;
    } else if (typeof backendEval?.remainingMinutes === 'number') {
      deltaMs = backendEval.remainingMinutes * 60_000;
    } else if (incident.resolvedAt) {
      const resolvedMs = toTimestamp(incident.resolvedAt);
      deltaMs = resolvedMs != null ? targets.resolveDueMs - resolvedMs : null;
    }

    const computedStatus = deltaMs == null || deltaMs >= 0 ? SLA_STATES.MET : SLA_STATES.BREACHED_RESOLVED;
    const status = validExplicitStatus || computedStatus;

    return {
      status,
      activeTarget: 'completed',
      dueAt: targets.resolveDueAt,
      remainingMs: deltaMs,
      overageMs: deltaMs != null && deltaMs < 0 ? Math.abs(deltaMs) : 0,
      percentElapsed:
        incident.resolvedAt && hasExplicitResolveDue
          ? Math.min(
              100,
              Math.max(0, Math.round(((toTimestamp(incident.resolvedAt) - targets.createdMs) / resolveWindowMs) * 100))
            )
          : 100,
      resolveDueAt: targets.resolveDueAt,
      ackDueAt: targets.ackDueAt,
      isResolved: true,
      isBreached: status === SLA_STATES.BREACHED_RESOLVED,
    };
  }

  let activeTarget;
  if (backendEval?.activeTarget === 'ack' || backendEval?.activeTarget === 'resolve') {
    activeTarget = backendEval.activeTarget;
  } else if (incident.status === 'open' && !incident.acknowledgedAt) {
    activeTarget = 'ack';
  } else {
    activeTarget = 'resolve';
  }

  const isAckTarget = activeTarget === 'ack';
  const activeDueMs = isAckTarget ? targets.ackDueMs : targets.resolveDueMs;
  const activeDueIso = isAckTarget ? targets.ackDueAt : targets.resolveDueAt;
  const activeWindowMs = isAckTarget ? ackWindowMs : resolveWindowMs;
  const hasExplicitActiveDue = isAckTarget ? hasExplicitAckDue : hasExplicitResolveDue;

  let remainingMs;
  if (hasExplicitActiveDue) {
    remainingMs = Math.round(activeDueMs - nowMs);
  } else if (typeof backendEval?.remainingMs === 'number') {
    remainingMs = backendEval.remainingMs;
  } else if (typeof backendEval?.remainingMinutes === 'number') {
    remainingMs = backendEval.remainingMinutes * 60_000;
  } else {
    remainingMs = Math.round(activeDueMs - nowMs);
  }

  const resolveBreached = hasExplicitResolveDue ? nowMs > targets.resolveDueMs : false;
  let computedStatus = SLA_STATES.ON_TRACK;
  if (remainingMs <= 0 || resolveBreached) {
    computedStatus = SLA_STATES.BREACHED;
  } else if (remainingMs / activeWindowMs <= AT_RISK_RATIO) {
    computedStatus = SLA_STATES.AT_RISK;
  }

  const status = validExplicitStatus || computedStatus;
  const percentElapsed = Math.max(
    0,
    Math.min(100, Math.round(((activeWindowMs - remainingMs) / activeWindowMs) * 100))
  );

  return {
    status,
    activeTarget,
    dueAt: activeDueIso,
    remainingMs,
    overageMs: remainingMs < 0 ? Math.abs(remainingMs) : 0,
    percentElapsed,
    resolveDueAt: targets.resolveDueAt,
    ackDueAt: targets.ackDueAt,
    isResolved: false,
    isBreached: status === SLA_STATES.BREACHED,
  };
}

/**
 * Formats a concise badge text from an SLA evaluation result.
 */
export function formatSlaBadgeText(evaluation) {
  const status = evaluation?.status || SLA_STATES.ON_TRACK;
  const remainingMs = evaluation?.remainingMs;
  const hasDuration = typeof remainingMs === 'number' && !Number.isNaN(remainingMs);
  const isAck = evaluation?.activeTarget === 'ack';

  switch (status) {
    case SLA_STATES.MET:
      return hasDuration && remainingMs > 0
        ? `SLA Met · ${formatSlaDuration(remainingMs)} spare`
        : 'SLA Met';
    case SLA_STATES.BREACHED_RESOLVED:
      return hasDuration && remainingMs < 0
        ? `Resolved Late (+${formatSlaDuration(Math.abs(remainingMs))})`
        : 'Resolved Late';
    case SLA_STATES.BREACHED:
      if (isAck) {
        return hasDuration && remainingMs < 0
          ? `Ack Breached +${formatSlaDuration(Math.abs(remainingMs))}`
          : 'Ack Breached';
      }
      return hasDuration && remainingMs < 0
        ? `Breached +${formatSlaDuration(Math.abs(remainingMs))}`
        : 'SLA Breached';
    case SLA_STATES.AT_RISK:
      if (isAck) {
        return hasDuration && remainingMs > 0
          ? `Ack At Risk · ${formatSlaDuration(remainingMs)} left`
          : 'Ack At Risk';
      }
      return hasDuration && remainingMs > 0
        ? `At Risk · ${formatSlaDuration(remainingMs)} left`
        : 'At Risk';
    case SLA_STATES.ON_TRACK:
    default:
      if (isAck) {
        return hasDuration && remainingMs > 0
          ? `Ack · ${formatSlaDuration(remainingMs)} left`
          : 'Ack On Track';
      }
      return hasDuration && remainingMs > 0
        ? `On Track · ${formatSlaDuration(remainingMs)} left`
        : 'On Track';
  }
}
