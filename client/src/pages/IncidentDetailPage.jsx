import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Edit3,
  Loader2,
  Server,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { listUsers } from '../api/authApi';
import {
  addIncidentNote,
  deleteIncident,
  getIncident,
  updateIncident,
} from '../api/incidentsApi';
import { listRunbooks } from '../api/runbooksApi';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { IncidentFormModal } from '../components/IncidentFormModal';
import { SeverityBadge } from '../components/SeverityBadge';
import { SlaTimerBadge } from '../components/SlaTimerBadge';
import { StatusBadge } from '../components/StatusBadge';
import { TimelineFeed } from '../components/TimelineFeed';
import { formatDateTime, formatRelativeTime } from '../utils/formatters';
import { ALLOWED_TRANSITIONS, getSlaTargets } from '../utils/sla';

const SEVERITIES = ['SEV-1', 'SEV-2', 'SEV-3', 'SEV-4'];

function extractId(value) {
  if (!value) return '';
  return typeof value === 'string' ? value : value._id || value.id || '';
}

function ensureSelectedOption(list, selectedEntity, labelKey) {
  if (!selectedEntity || typeof selectedEntity !== 'object') return list;
  const selectedId = extractId(selectedEntity);
  if (!selectedId) return list;
  if (list.some((item) => (item._id || item.id) === selectedId)) return list;
  return selectedEntity[labelKey] ? [selectedEntity, ...list] : list;
}

function getTransitionConfig(currentStatus, nextStatus) {
  switch (nextStatus) {
    case 'investigating':
      return {
        label: currentStatus === 'open' ? 'Start Investigation' : 'Reopen Investigation',
        className: 'border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25',
      };
    case 'mitigated':
      return {
        label: 'Mark Mitigated',
        className: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25',
      };
    case 'resolved':
      return {
        label: 'Resolve Incident',
        className: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25',
      };
    case 'open':
    default:
      return {
        label: 'Return to Open',
        className: 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700',
      };
  }
}

export function IncidentDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [incident, setIncident] = useState(null);
  const [events, setEvents] = useState([]);
  const [users, setUsers] = useState([]);
  const [runbooks, setRunbooks] = useState([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState(null);

  const [busyAction, setBusyAction] = useState(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [resolveOpen, setResolveOpen] = useState(false);
  const [resolutionSummary, setResolutionSummary] = useState('');
  const [resolutionError, setResolutionError] = useState(null);

  const loadWorkspace = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      setLoadError(null);

      try {
        const [incRes, usersRes, runbooksRes] = await Promise.all([
          getIncident(id),
          listUsers().catch(() => null),
          listRunbooks({ limit: 50 }).catch(() => null),
        ]);

        const incData = incRes?.incident ?? incRes;
        setIncident(incData || null);
        setEvents(Array.isArray(incRes?.events) ? incRes.events : []);

        if (usersRes) {
          const list = Array.isArray(usersRes) ? usersRes : usersRes.users || [];
          setUsers(Array.isArray(list) ? list : []);
        }
        if (runbooksRes) {
          const list = Array.isArray(runbooksRes) ? runbooksRes : runbooksRes.items || [];
          setRunbooks(Array.isArray(list) ? list : []);
        }
      } catch (err) {
        setLoadError(err?.message || 'Unable to load incident details.');
      } finally {
        setLoading(false);
      }
    },
    [id]
  );

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const refreshIncidentOnly = useCallback(async () => {
    const res = await getIncident(id);
    setIncident(res?.incident ?? res ?? null);
    if (Array.isArray(res?.events)) {
      setEvents(res.events);
    }
  }, [id]);

  const handlePatch = async (actionKey, payload) => {
    setActionError(null);
    setBusyAction(actionKey);
    try {
      await updateIncident(id, payload);
      await refreshIncidentOnly();
      return true;
    } catch (err) {
      setActionError(err?.message || 'Failed to update incident.');
      return false;
    } finally {
      setBusyAction(null);
    }
  };

  const handleTransitionClick = async (nextStatus) => {
    if (nextStatus === 'resolved') {
      setResolutionSummary(incident?.resolutionSummary || '');
      setResolutionError(null);
      setResolveOpen(true);
      return;
    }
    await handlePatch(`status:${nextStatus}`, { status: nextStatus });
  };

  const handleResolveSubmit = async (event) => {
    event.preventDefault();
    const trimmed = resolutionSummary.trim();
    if (trimmed.length > 3000) {
      setResolutionError('Resolution summary cannot exceed 3000 characters.');
      return;
    }
    setResolutionError(null);
    const ok = await handlePatch('status:resolved', {
      status: 'resolved',
      resolutionSummary: trimmed,
    });
    if (ok) {
      setResolveOpen(false);
    }
  };

  const handleAddNote = async (message) => {
    const res = await addIncidentNote(id, { message });
    if (res?.event) {
      setEvents((prev) => [...prev, res.event]);
    } else {
      await refreshIncidentOnly();
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setActionError(null);
    try {
      await deleteIncident(id);
      navigate('/incidents', { replace: true });
    } catch (err) {
      setActionError(err?.message || 'Failed to delete incident.');
      setDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-5 w-36 animate-pulse rounded bg-slate-800/70" />
        <div className="h-32 animate-pulse rounded-xl bg-slate-900/90" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="h-80 animate-pulse rounded-xl bg-slate-900/90 lg:col-span-2" />
          <div className="h-80 animate-pulse rounded-xl bg-slate-900/90" />
        </div>
      </div>
    );
  }

  if (loadError || !incident) {
    return (
      <div className="space-y-4">
        <Link
          to="/incidents"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 hover:text-cyan-300"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Incident Queue</span>
        </Link>

        <EmptyState
          icon={AlertCircle}
          title="Incident unavailable"
          description={loadError || 'This incident record could not be found or may have been deleted.'}
          action={
            <button
              type="button"
              onClick={() => loadWorkspace()}
              className="rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
            >
              Retry
            </button>
          }
        />
      </div>
    );
  }

  const slaTargets = getSlaTargets(incident);
  const allowedTransitions = ALLOWED_TRANSITIONS[incident.status] || [];
  const userOptions = ensureSelectedOption(users, incident.assignee, 'name');
  const runbookOptions = ensureSelectedOption(runbooks, incident.linkedRunbook, 'title');

  const linkedRunbook =
    incident.linkedRunbook && typeof incident.linkedRunbook === 'object'
      ? incident.linkedRunbook
      : null;
  const linkedRunbookId = extractId(incident.linkedRunbook);
  const checklistPreview = Array.isArray(linkedRunbook?.checklist)
    ? [...linkedRunbook.checklist].sort((a, b) => (a.stepOrder ?? 0) - (b.stepOrder ?? 0))
    : [];

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/incidents"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 hover:text-cyan-300"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Incident Queue</span>
        </Link>
      </div>

      {actionError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      ) : null}

      {/* Incident Header & Action Controls */}
      <section className="rounded-xl border border-slate-800/90 bg-slate-900/85 p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-xs font-semibold text-cyan-300">
                {incident.incidentKey || id}
              </span>
              <SeverityBadge severity={incident.severity} size="md" />
              <StatusBadge status={incident.status} size="md" />
              <SlaTimerBadge incident={incident} live />
            </div>

            <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
              {incident.title}
            </h1>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5 font-mono text-slate-200">
                <Server className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                {incident.service}
              </span>
              {incident.environment ? (
                <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-300">
                  {incident.environment}
                </span>
              ) : null}
              <span>
                Ack due:{' '}
                <strong className="font-mono font-medium text-slate-200">
                  {formatDateTime(slaTargets.ackDueAt)}
                </strong>
              </span>
              <span>
                Resolve due:{' '}
                <strong className="font-mono font-medium text-slate-200">
                  {formatDateTime(slaTargets.resolveDueAt)}
                </strong>
              </span>
              <span className="font-mono">
                Updated {formatRelativeTime(incident.updatedAt || incident.createdAt)}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              disabled={Boolean(busyAction)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700 disabled:opacity-50"
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              disabled={Boolean(busyAction)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 transition-colors hover:bg-rose-500/20 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Delete</span>
            </button>
          </div>
        </div>

        {/* Lifecycle Transitions */}
        {allowedTransitions.length > 0 ? (
          <div className="mt-5 border-t border-slate-800/80 pt-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="mr-1 font-mono text-[11px] uppercase tracking-wider text-slate-400">
                Transitions
              </span>
              {allowedTransitions.map((nextStatus) => {
                const cfg = getTransitionConfig(incident.status, nextStatus);
                const isBusy = busyAction === `status:${nextStatus}`;
                return (
                  <button
                    key={nextStatus}
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => handleTransitionClick(nextStatus)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${cfg.className}`}
                  >
                    {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
                    <span>{cfg.label}</span>
                  </button>
                );
              })}
            </div>

            {resolveOpen ? (
              <form
                onSubmit={handleResolveSubmit}
                className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="resolution-summary-input"
                    className="flex items-center gap-1.5 text-xs font-semibold text-emerald-200"
                  >
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                    <span>Resolution Summary</span>
                  </label>
                  <span className="font-mono text-[11px] text-slate-400">Optional · max 3000 chars</span>
                </div>

                <textarea
                  id="resolution-summary-input"
                  rows={3}
                  value={resolutionSummary}
                  onChange={(e) => {
                    setResolutionSummary(e.target.value);
                    if (resolutionError) setResolutionError(null);
                  }}
                  placeholder="Document root cause, mitigation applied, and verification results..."
                  className="mt-2.5 w-full rounded-lg border border-slate-800 bg-slate-950/90 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-500/60 focus:outline-none"
                />
                {resolutionError ? (
                  <p className="mt-1.5 text-xs text-rose-400">{resolutionError}</p>
                ) : null}

                <div className="mt-3 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={busyAction === 'status:resolved'}
                    onClick={() => setResolveOpen(false)}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction === 'status:resolved'}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                  >
                    {busyAction === 'status:resolved' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : null}
                    <span>Confirm Resolution</span>
                  </button>
                </div>
              </form>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Main Content + Sidebar */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left Column: Description, Resolution Summary & Timeline */}
        <div className="space-y-6 lg:col-span-2">
          <section className="rounded-xl border border-slate-800/90 bg-slate-900/85 p-5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Incident Description
            </h2>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-200">
              {incident.description}
            </p>

            {incident.resolutionSummary || incident.status === 'resolved' ? (
              <div className="mt-5 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Resolution Summary</span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-200">
                  {incident.resolutionSummary || 'Resolved without an additional summary note.'}
                </p>
              </div>
            ) : null}
          </section>

          <TimelineFeed events={events} onAddNote={handleAddNote} />
        </div>

        {/* Right Sidebar: Quick Controls, Linked Runbook, SLA Metadata */}
        <aside className="space-y-6">
          {/* Quick-Update Controls */}
          <section className="rounded-xl border border-slate-800/90 bg-slate-900/85 p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Incident Triage Controls
              </h2>
              {busyAction && !busyAction.startsWith('status:') ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" aria-hidden="true" />
              ) : null}
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="quick-assignee" className="mb-1.5 block text-xs font-medium text-slate-300">
                  Assignee
                </label>
                <select
                  id="quick-assignee"
                  value={extractId(incident.assignee)}
                  disabled={Boolean(busyAction)}
                  onChange={(e) =>
                    handlePatch('assignee', { assignee: e.target.value ? e.target.value : null })
                  }
                  className="w-full rounded-lg border border-slate-800 bg-slate-950/90 px-3 py-2 text-xs text-slate-100 focus:border-cyan-500/60 focus:outline-none disabled:opacity-60"
                >
                  <option value="">Unassigned</option>
                  {userOptions.map((u) => {
                    const uid = u._id || u.id;
                    return (
                      <option key={uid} value={uid}>
                        {u.name} ({u.role || 'engineer'})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label htmlFor="quick-severity" className="mb-1.5 block text-xs font-medium text-slate-300">
                  Severity
                </label>
                <select
                  id="quick-severity"
                  value={incident.severity}
                  disabled={Boolean(busyAction)}
                  onChange={(e) => handlePatch('severity', { severity: e.target.value })}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950/90 px-3 py-2 text-xs text-slate-100 focus:border-cyan-500/60 focus:outline-none disabled:opacity-60"
                >
                  {SEVERITIES.map((sev) => (
                    <option key={sev} value={sev}>
                      {sev}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="quick-runbook" className="mb-1.5 block text-xs font-medium text-slate-300">
                  Linked Runbook
                </label>
                <select
                  id="quick-runbook"
                  value={linkedRunbookId}
                  disabled={Boolean(busyAction)}
                  onChange={(e) =>
                    handlePatch('linkedRunbook', {
                      linkedRunbook: e.target.value ? e.target.value : null,
                    })
                  }
                  className="w-full rounded-lg border border-slate-800 bg-slate-950/90 px-3 py-2 text-xs text-slate-100 focus:border-cyan-500/60 focus:outline-none disabled:opacity-60"
                >
                  <option value="">None linked</option>
                  {runbookOptions.map((rb) => {
                    const rid = rb._id || rb.id;
                    return (
                      <option key={rid} value={rid}>
                        {rb.title} · {rb.service}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
          </section>

          {/* Linked Runbook Preview Card */}
          <section className="rounded-xl border border-slate-800/90 bg-slate-900/85 p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Runbook Playbook
                </h2>
              </div>
              {linkedRunbookId ? (
                <Link
                  to={`/runbooks/${linkedRunbookId}`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-cyan-400 hover:text-cyan-300"
                >
                  <span>Open</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              ) : null}
            </div>

            {linkedRunbook ? (
              <div className="mt-3.5 space-y-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/runbooks/${linkedRunbookId}`}
                      className="text-sm font-semibold text-white hover:text-cyan-300"
                    >
                      {linkedRunbook.title}
                    </Link>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    {linkedRunbook.service ? (
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                        {linkedRunbook.service}
                      </span>
                    ) : null}
                    {linkedRunbook.severityScope ? (
                      <SeverityBadge severity={linkedRunbook.severityScope} />
                    ) : null}
                  </div>
                </div>

                {linkedRunbook.summary ? (
                  <p className="text-xs leading-relaxed text-slate-300">{linkedRunbook.summary}</p>
                ) : null}

                {checklistPreview.length > 0 ? (
                  <div className="space-y-2 border-t border-slate-800/80 pt-3">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Checklist Preview ({checklistPreview.length} steps)
                    </p>
                    <ol className="space-y-2">
                      {checklistPreview.slice(0, 3).map((step, idx) => (
                        <li
                          key={step._id || step.stepOrder || idx}
                          className="rounded-lg border border-slate-800/80 bg-slate-950/60 p-2.5 text-xs"
                        >
                          <div className="font-medium text-slate-200">
                            <span className="mr-1.5 font-mono text-cyan-400">
                              {step.stepOrder ?? idx + 1}.
                            </span>
                            {step.title}
                          </div>
                          {step.command ? (
                            <code className="mt-1.5 block truncate rounded bg-slate-900 px-2 py-1 font-mono text-[11px] text-cyan-300">
                              {step.command}
                            </code>
                          ) : null}
                        </li>
                      ))}
                    </ol>
                    {checklistPreview.length > 3 ? (
                      <Link
                        to={`/runbooks/${linkedRunbookId}`}
                        className="inline-block text-xs font-medium text-cyan-400 hover:text-cyan-300"
                      >
                        +{checklistPreview.length - 3} more steps in full runbook →
                      </Link>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="mt-3 text-xs leading-relaxed text-slate-400">
                No runbook linked yet. Choose a playbook above to surface remediation steps here.
              </p>
            )}
          </section>

          {/* SLA & Audit Metadata */}
          <section className="rounded-xl border border-slate-800/90 bg-slate-900/85 p-5">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-slate-400" aria-hidden="true" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                SLA &amp; Audit Metadata
              </h2>
            </div>

            <dl className="mt-4 space-y-2.5 text-xs">
              <div className="flex justify-between gap-2 border-b border-slate-800/70 pb-2">
                <dt className="text-slate-400">Reporter</dt>
                <dd className="font-medium text-slate-200">
                  {incident.reporter?.name || 'Unknown'}
                </dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-800/70 pb-2">
                <dt className="text-slate-400">Opened</dt>
                <dd className="font-mono text-slate-200">{formatDateTime(incident.createdAt)}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-800/70 pb-2">
                <dt className="text-slate-400">Ack Target</dt>
                <dd className="font-mono text-slate-200">{formatDateTime(slaTargets.ackDueAt)}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-800/70 pb-2">
                <dt className="text-slate-400">Resolve Target</dt>
                <dd className="font-mono text-slate-200">{formatDateTime(slaTargets.resolveDueAt)}</dd>
              </div>
              {incident.acknowledgedAt ? (
                <div className="flex justify-between gap-2 border-b border-slate-800/70 pb-2">
                  <dt className="text-slate-400">Acknowledged</dt>
                  <dd className="font-mono text-slate-200">
                    {formatDateTime(incident.acknowledgedAt)}
                  </dd>
                </div>
              ) : null}
              {incident.mitigatedAt ? (
                <div className="flex justify-between gap-2 border-b border-slate-800/70 pb-2">
                  <dt className="text-slate-400">Mitigated</dt>
                  <dd className="font-mono text-slate-200">{formatDateTime(incident.mitigatedAt)}</dd>
                </div>
              ) : null}
              {incident.resolvedAt ? (
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-400">Resolved</dt>
                  <dd className="font-mono text-emerald-300">
                    {formatDateTime(incident.resolvedAt)}
                  </dd>
                </div>
              ) : null}
            </dl>
          </section>
        </aside>
      </div>

      <IncidentFormModal
        open={editOpen}
        incident={incident}
        users={users}
        runbooks={runbooks}
        onClose={() => setEditOpen(false)}
        onSaved={() => refreshIncidentOnly()}
      />

      <ConfirmDialog
        open={deleteOpen}
        title={`Delete ${incident.incidentKey || 'Incident'}?`}
        message="This permanently removes the incident record and all associated timeline events. This action cannot be undone."
        confirmLabel="Delete Incident"
        variant="danger"
        loading={deleting}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
