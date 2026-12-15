import { useEffect, useState } from 'react';
import { AlertOctagon, AlertTriangle, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { formatDateTime } from '../utils/formatters';
import { SLA_STATES, evaluateSla, formatSlaBadgeText } from '../utils/sla';

const SLA_STYLE_MAP = {
  [SLA_STATES.ON_TRACK]: {
    badgeClass: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
    Icon: Clock,
    label: 'On Track',
  },
  [SLA_STATES.AT_RISK]: {
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    Icon: AlertTriangle,
    label: 'At Risk',
  },
  [SLA_STATES.BREACHED]: {
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/45',
    Icon: AlertOctagon,
    label: 'SLA Breached',
  },
  [SLA_STATES.MET]: {
    badgeClass: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
    Icon: CheckCircle2,
    label: 'SLA Met',
  },
  [SLA_STATES.BREACHED_RESOLVED]: {
    badgeClass: 'bg-rose-950/70 text-rose-300 border-rose-500/30',
    Icon: XCircle,
    label: 'Resolved Late',
  },
};

function buildTooltip(evaluation) {
  if (evaluation.activeTarget === 'ack') {
    const due = evaluation.ackDueAt ? ` (due ${formatDateTime(evaluation.ackDueAt)})` : '';
    return `Acknowledgement SLA target${due}`;
  }
  if (evaluation.activeTarget === 'completed') {
    const due = evaluation.resolveDueAt ? ` (target ${formatDateTime(evaluation.resolveDueAt)})` : '';
    return evaluation.isBreached
      ? `Resolved after SLA target${due}`
      : `Resolved within SLA target${due}`;
  }
  const due = evaluation.resolveDueAt ? ` (due ${formatDateTime(evaluation.resolveDueAt)})` : '';
  return `Resolution SLA target${due}`;
}

export function SlaTimerBadge({
  incident = null,
  slaEvaluation = null,
  status = null,
  remainingMs = null,
  dueAt = null,
  resolvedAt = null,
  now = null,
  live = false,
  className = '',
}) {
  const [tickNow, setTickNow] = useState(() => Date.now());

  useEffect(() => {
    if (!live || now !== null) return undefined;
    const id = window.setInterval(() => setTickNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [live, now]);

  const effectiveNow = now ?? tickNow;

  let evaluation;
  if (incident) {
    evaluation = evaluateSla(incident, effectiveNow);
  } else {
    const resolvedStatus = status || slaEvaluation?.status || slaEvaluation?.slaStatus || SLA_STATES.ON_TRACK;
    const isResolvedStatus =
      resolvedStatus === SLA_STATES.MET || resolvedStatus === SLA_STATES.BREACHED_RESOLVED;

    const syntheticIncident = {
      status: isResolvedStatus ? 'resolved' : 'open',
      resolvedAt: resolvedAt || undefined,
      slaTargets: dueAt ? { resolveDueAt: dueAt } : undefined,
      slaEvaluation: {
        ...(slaEvaluation || {}),
        activeTarget: slaEvaluation?.activeTarget ?? (isResolvedStatus ? 'completed' : 'resolve'),
        status: resolvedStatus,
        remainingMs: remainingMs ?? slaEvaluation?.remainingMs ?? null,
      },
    };
    evaluation = evaluateSla(syntheticIncident, effectiveNow);
  }

  const style = SLA_STYLE_MAP[evaluation.status] || SLA_STYLE_MAP[SLA_STATES.ON_TRACK];
  const Icon = style.Icon;
  const text = formatSlaBadgeText(evaluation);
  const tooltip = buildTooltip(evaluation);

  return (
    <span
      data-testid="sla-timer-badge"
      data-sla-status={evaluation.status}
      data-sla-target={evaluation.activeTarget}
      title={tooltip}
      aria-label={`SLA status: ${text}`}
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap ${style.badgeClass} ${className}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}
