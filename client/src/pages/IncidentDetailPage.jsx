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
        className: 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100/70',
      };
    case 'mitigated':
      return {
        label: 'Mark Mitigated',
        className: 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100/70',
      };
    case 'resolved':
      return {
        label: 'Resolve Incident',
        className: 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100/70',
      };
    case 'open':
    default:
      return {
        label: 'Return to Open',
        className: 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50',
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
        <div className="h-5 w-36 animate-pulse rounded bg-zinc-200" />
        <div className="h-32 animate-pulse rounded-lg border border-zinc-200 bg-zinc-100" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="h-80 animate-pulse rounded-lg border border-zinc-200 bg-zinc-100 lg:col-span-2" />
          <div className="h-80 animate-pulse rounded-lg border border-zinc-200 bg-zinc-100" />
        </div>
      </div>
    );
  }

  if (loadError || !incident) {
    return (
      <div className="space-y-4">
        <Link
          to="/incidents"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 transition-colors hover:text-zinc-900"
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
              className="rounded-md bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-indigo-700"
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

  const selectControlClass =
    'w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 transition-colors focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 disabled:bg-zinc-50 disabled:text-zinc-500 disabled:opacity-60';

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/incidents"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 transition-colors hover:text-zinc-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Incident Queue</span>
        </Link>
      </div>

      {actionError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      ) : null}

      {/* Incident Header & Action Controls */}
      <section className="rounded-lg border border-zinc-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-800">
                {incident.incidentKey || id}
              </span>
              <SeverityBadge severity={incident.severity} size="md" />
              <StatusBadge status={incident.status} size="md" />
              <SlaTimerBadge incident={incident} live />
            </div>

            <h1 className="text-xl font-semibold tracking-tight text-zinc-900 sm:text-2xl">
              {incident.title}
            </h1>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-zinc-500">
              <span className="inline-flex items-center gap-1.5 font-mono text-zinc-800">
                <Server className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
                {incident.service}
              </span>
              {incident.environment ? (
                <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-600">
                  {incident.environment}
                </span>
              ) : null}
              <span>
                Ack due:{' '}
                <strong className="font-mono font-medium text-zinc-800">
                  {formatDateTime(slaTargets.ackDueAt)}
                </strong>
              </span>
              <span>
                Resolve due:{' '}
                <strong className="font-mono font-medium text-zinc-800">
                  {formatDateTime(slaTargets.resolveDueAt)}
                </strong>
              </span>
              <span className="font-mono text-zinc-500">
                Updated {formatRelativeTime(incident.updatedAt || incident.createdAt)}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              disabled={Boolean(busyAction)}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 disabled:opacity-50"
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              disabled={Boolean(busyAction)}
              className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Delete</span>
            </button>
          </div>
        </div>

        {/* Lifecycle Transitions */}
        {allowedTransitions.length > 0 ? (
          <div className="mt-5 border-t border-zinc-200 pt-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="mr-1 font-mono text-[11px] font-medium uppercase tracking-wider text-zinc-500">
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
                    className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${cfg.className}`}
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
                className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-emerald-950"
              >
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="resolution-summary-input"
                    className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900"
                  >
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    <span>Resolution Summary</span>
                  </label>
                  <span className="font-mono text-[11px] text-emerald-800/75">Optional · max 3000 chars</span>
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
                  className="mt-2.5 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
                />
                {resolutionError ? (
                  <p className="mt-1.5 text-xs text-rose-600">{resolutionError}</p>
                ) : null}

                <div className="mt-3 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={busyAction === 'status:resolved'}
                    onClick={() => setResolveOpen(false)}
                    className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction === 'status:resolved'}
                    className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-60"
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
          <section className="rounded-lg border border-zinc-200 bg-white p-5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Incident Description
            </h2>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-zinc-700">
              {incident.description}
            </p>

            {incident.resolutionSummary || incident.status === 'resolved' ? (
              <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-emerald-950">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-800">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  <span>Resolution Summary</span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-emerald-950">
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
          <section className="rounded-lg border border-zinc-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Incident Triage Controls
              </h2>
              {busyAction && !busyAction.startsWith('status:') ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" aria-hidden="true" />
              ) : null}
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="quick-assignee" className="mb-1.5 block text-xs font-medium text-zinc-700">
                  Assignee
                </label>
                <select
                  id="quick-assignee"
                  value={extractId(incident.assignee)}
                  disabled={Boolean(busyAction)}
                  onChange={(e) =>
                    handlePatch('assignee', { assignee: e.target.value ? e.target.value : null })
                  }
                  className={selectControlClass}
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
                <label htmlFor="quick-severity" className="mb-1.5 block text-xs font-medium text-zinc-700">
                  Severity
                </label>
                <select
                  id="quick-severity"
                  value={incident.severity}
                  disabled={Boolean(busyAction)}
                  onChange={(e) => handlePatch('severity', { severity: e.target.value })}
                  className={selectControlClass}
                >
                  {SEVERITIES.map((sev) => (
                    <option key={sev} value={sev}>
                      {sev}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="quick-runbook" className="mb-1.5 block text-xs font-medium text-zinc-700">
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
                  className={selectControlClass}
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
          <section className="rounded-lg border border-zinc-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Runbook Playbook
                </h2>
              </div>
              {linkedRunbookId ? (
                <Link
                  to={`/runbooks/${linkedRunbookId}`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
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
                      className="text-sm font-semibold text-zinc-900 hover:text-indigo-600"
                    >
                      {linkedRunbook.title}
                    </Link>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    {linkedRunbook.service ? (
                      <span className="rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-700">
                        {linkedRunbook.service}
                      </span>
                    ) : null}
                    {linkedRunbook.severityScope ? (
                      <SeverityBadge severity={linkedRunbook.severityScope} />
                    ) : null}
                  </div>
                </div>

                {linkedRunbook.summary ? (
                  <p className="text-xs leading-relaxed text-zinc-600">{linkedRunbook.summary}</p>
                ) : null}

                {checklistPreview.length > 0 ? (
                  <div className="space-y-2 border-t border-zinc-200 pt-3">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      Checklist Preview ({checklistPreview.length} steps)
                    </p>
                    <ol className="space-y-2">
                      {checklistPreview.slice(0, 3).map((step, idx) => (
                        <li
                          key={step._id || step.stepOrder || idx}
                          className="rounded-md border border-zinc-200 bg-zinc-50/70 p-2.5 text-xs"
                        >
                          <div className="font-medium text-zinc-800">
                            <span className="mr-1.5 font-mono text-indigo-600">
                              {step.stepOrder ?? idx + 1}.
                            </span>
                            {step.title}
                          </div>
                          {step.command ? (
                            <code className="mt-1.5 block truncate rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-[11px] text-zinc-100">
                              {step.command}
                            </code>
                          ) : null}
                        </li>
                      ))}
                    </ol>
                    {checklistPreview.length > 3 ? (
                      <Link
                        to={`/runbooks/${linkedRunbookId}`}
                        className="inline-block text-xs font-medium text-indigo-600 hover:text-indigo-700"
                      >
                        +{checklistPreview.length - 3} more steps in full runbook →
                      </Link>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="mt-3 text-xs leading-relaxed text-zinc-500">
                No runbook linked yet. Choose a playbook above to surface remediation steps here.
              </p>
            )}
          </section>

          {/* SLA & Audit Metadata */}
          <section className="rounded-lg border border-zinc-200 bg-white p-5">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-zinc-500" aria-hidden="true" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                SLA &amp; Audit Metadata
              </h2>
            </div>

            <dl className="mt-4 divide-y divide-zinc-100 text-xs">
              <div className="flex justify-between gap-2 py-2 first:pt-0 last:pb-0">
                <dt className="text-zinc-500">Reporter</dt>
                <dd className="font-medium text-zinc-900">
                  {incident.reporter?.name || 'Unknown'}
                </dd>
              </div>
              <div className="flex justify-between gap-2 py-2 first:pt-0 last:pb-0">
                <dt className="text-zinc-500">Opened</dt>
                <dd className="font-mono text-zinc-800">{formatDateTime(incident.createdAt)}</dd>
              </div>
              <div className="flex justify-between gap-2 py-2 first:pt-0 last:pb-0">
                <dt className="text-zinc-500">Ack Target</dt>
                <dd className="font-mono text-zinc-800">{formatDateTime(slaTargets.ackDueAt)}</dd>
              </div>
              <div className="flex justify-between gap-2 py-2 first:pt-0 last:pb-0">
                <dt className="text-zinc-500">Resolve Target</dt>
                <dd className="font-mono text-zinc-800">{formatDateTime(slaTargets.resolveDueAt)}</dd>
              </div>
              {incident.acknowledgedAt ? (
                <div className="flex justify-between gap-2 py-2 first:pt-0 last:pb-0">
                  <dt className="text-zinc-500">Acknowledged</dt>
                  <dd className="font-mono text-zinc-800">
                    {formatDateTime(incident.acknowledgedAt)}
                  </dd>
                </div>
              ) : null}
              {incident.mitigatedAt ? (
                <div className="flex justify-between gap-2 py-2 first:pt-0 last:pb-0">
                  <dt className="text-zinc-500">Mitigated</dt>
                  <dd className="font-mono text-zinc-800">{formatDateTime(incident.mitigatedAt)}</dd>
                </div>
              ) : null}
              {incident.resolvedAt ? (
                <div className="flex justify-between gap-2 py-2 first:pt-0 last:pb-0">
                  <dt className="text-zinc-500">Resolved</dt>
                  <dd className="font-mono font-medium text-emerald-700">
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
