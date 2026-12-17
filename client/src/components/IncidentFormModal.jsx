import { useEffect, useId, useState } from 'react';
import { AlertCircle, Loader2, X } from 'lucide-react';
import { listUsers } from '../api/authApi';
import { createIncident, updateIncident } from '../api/incidentsApi';
import { listRunbooks } from '../api/runbooksApi';
import { SEVERITY_META } from '../utils/formatters';

const SEVERITIES = ['SEV-1', 'SEV-2', 'SEV-3', 'SEV-4'];
const ENVIRONMENTS = ['production', 'staging', 'dev'];

function extractEntityId(value) {
  if (!value) return '';
  return typeof value === 'string' ? value : value._id || value.id || '';
}

function buildInitialForm(incident) {
  return {
    title: incident?.title || '',
    description: incident?.description || '',
    service: incident?.service || '',
    environment: incident?.environment || 'production',
    severity: incident?.severity || 'SEV-2',
    assignee: extractEntityId(incident?.assignee),
    linkedRunbook: extractEntityId(incident?.linkedRunbook),
  };
}

function ensureSelectedOption(list, selectedEntity, labelKey = 'name') {
  if (!selectedEntity || typeof selectedEntity !== 'object') return list;
  const selectedId = extractEntityId(selectedEntity);
  if (!selectedId) return list;
  const exists = list.some((item) => (item._id || item.id) === selectedId);
  if (exists) return list;
  return selectedEntity[labelKey] ? [selectedEntity, ...list] : list;
}

export function IncidentFormModal({
  open,
  incident = null,
  onClose,
  onSaved,
  users: preloadedUsers = null,
  runbooks: preloadedRunbooks = null,
}) {
  const titleId = useId();
  const isEdit = Boolean(incident && (incident._id || incident.id));

  const [form, setForm] = useState(() => buildInitialForm(incident));
  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [users, setUsers] = useState(() => (Array.isArray(preloadedUsers) ? preloadedUsers : []));
  const [runbooks, setRunbooks] = useState(() =>
    Array.isArray(preloadedRunbooks) ? preloadedRunbooks : []
  );
  const [loadingOptions, setLoadingOptions] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(buildInitialForm(incident));
    setFieldErrors({});
    setApiError(null);
  }, [open, incident]);

  useEffect(() => {
    if (!open) return undefined;

    const shouldLoadUsers = !Array.isArray(preloadedUsers);
    const shouldLoadRunbooks = !Array.isArray(preloadedRunbooks);

    if (Array.isArray(preloadedUsers)) setUsers(preloadedUsers);
    if (Array.isArray(preloadedRunbooks)) setRunbooks(preloadedRunbooks);

    if (!shouldLoadUsers && !shouldLoadRunbooks) return undefined;

    let cancelled = false;
    setLoadingOptions(true);

    Promise.all([
      shouldLoadUsers ? listUsers().catch(() => null) : Promise.resolve(null),
      shouldLoadRunbooks ? listRunbooks({ limit: 50 }).catch(() => null) : Promise.resolve(null),
    ])
      .then(([usersRes, runbooksRes]) => {
        if (cancelled) return;
        if (shouldLoadUsers && usersRes) {
          const list = Array.isArray(usersRes) ? usersRes : usersRes.users || [];
          setUsers(Array.isArray(list) ? list : []);
        }
        if (shouldLoadRunbooks && runbooksRes) {
          const list = Array.isArray(runbooksRes) ? runbooksRes : runbooksRes.items || [];
          setRunbooks(Array.isArray(list) ? list : []);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingOptions(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, preloadedUsers, preloadedRunbooks]);

  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !submitting) {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const updateField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: null }));
    }
  };

  const validate = () => {
    const errors = {};
    const title = form.title.trim();
    const description = form.description.trim();
    const service = form.service.trim();

    if (title.length < 3) {
      errors.title = 'Title must be at least 3 characters.';
    } else if (title.length > 200) {
      errors.title = 'Title cannot exceed 200 characters.';
    }

    if (description.length < 5) {
      errors.description = 'Description must be at least 5 characters.';
    } else if (description.length > 5000) {
      errors.description = 'Description cannot exceed 5000 characters.';
    }

    if (service.length < 2) {
      errors.service = 'Service name must be at least 2 characters.';
    } else if (service.length > 100) {
      errors.service = 'Service name cannot exceed 100 characters.';
    }

    if (!ENVIRONMENTS.includes(form.environment)) {
      errors.environment = 'Select a valid environment.';
    }

    if (!SEVERITIES.includes(form.severity)) {
      errors.severity = 'Select a valid severity.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setApiError(null);
    if (!validate()) return;

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      service: form.service.trim(),
      environment: form.environment,
      severity: form.severity,
      assignee: form.assignee ? form.assignee : null,
      linkedRunbook: form.linkedRunbook ? form.linkedRunbook : null,
    };

    setSubmitting(true);
    try {
      const response = isEdit
        ? await updateIncident(incident._id || incident.id, payload)
        : await createIncident(payload);
      const saved = response?.incident ?? response;
      onSaved?.(saved);
      onClose?.();
    } catch (err) {
      if (Array.isArray(err?.details)) {
        const nextFieldErrors = {};
        err.details.forEach((issue) => {
          if (issue?.path && issue?.message && !nextFieldErrors[issue.path]) {
            nextFieldErrors[issue.path] = issue.message;
          }
        });
        if (Object.keys(nextFieldErrors).length > 0) {
          setFieldErrors((prev) => ({ ...prev, ...nextFieldErrors }));
        }
      }
      setApiError(err?.message || 'Unable to save incident. Please review the form and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const userOptions = ensureSelectedOption(users, incident?.assignee, 'name');
  const runbookOptions = ensureSelectedOption(runbooks, incident?.linkedRunbook, 'title');

  const inputClass = (hasError) =>
    `w-full rounded-lg border bg-slate-950/90 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 transition-colors focus:outline-none ${
      hasError ? 'border-rose-500/60 focus:border-rose-400' : 'border-slate-800 focus:border-cyan-500/60'
    }`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs"
        onClick={() => {
          if (!submitting) onClose?.();
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 my-auto w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h2 id={titleId} className="text-base font-semibold text-white sm:text-lg">
              {isEdit ? `Edit Incident · ${incident.incidentKey || ''}` : 'Declare Incident'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {isEdit
                ? 'Update scope, severity SLA window, assignee, or linked runbook.'
                : 'Log a service disruption and start automated SLA acknowledgement tracking.'}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-200 disabled:opacity-50"
          >
            <X className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="max-h-[80vh] overflow-y-auto px-6 py-5">
          {apiError ? (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
              <span>{apiError}</span>
            </div>
          ) : null}

          <div className="space-y-4">
            <div>
              <label htmlFor="inc-title" className="mb-1.5 block text-xs font-medium text-slate-300">
                Incident Title <span className="text-rose-400">*</span>
              </label>
              <input
                id="inc-title"
                type="text"
                value={form.title}
                onChange={(e) => updateField('title', e.target.value)}
                placeholder="e.g., Elevated 502 responses on checkout-api"
                aria-invalid={Boolean(fieldErrors.title)}
                className={inputClass(fieldErrors.title)}
              />
              {fieldErrors.title ? (
                <p className="mt-1 text-xs text-rose-400">{fieldErrors.title}</p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="inc-service" className="mb-1.5 block text-xs font-medium text-slate-300">
                  Affected Service <span className="text-rose-400">*</span>
                </label>
                <input
                  id="inc-service"
                  type="text"
                  value={form.service}
                  onChange={(e) => updateField('service', e.target.value)}
                  placeholder="checkout-api"
                  aria-invalid={Boolean(fieldErrors.service)}
                  className={`${inputClass(fieldErrors.service)} font-mono`}
                />
                {fieldErrors.service ? (
                  <p className="mt-1 text-xs text-rose-400">{fieldErrors.service}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="inc-environment" className="mb-1.5 block text-xs font-medium text-slate-300">
                  Environment
                </label>
                <select
                  id="inc-environment"
                  value={form.environment}
                  onChange={(e) => updateField('environment', e.target.value)}
                  aria-invalid={Boolean(fieldErrors.environment)}
                  className={inputClass(fieldErrors.environment)}
                >
                  {ENVIRONMENTS.map((env) => (
                    <option key={env} value={env}>
                      {env}
                    </option>
                  ))}
                </select>
                {fieldErrors.environment ? (
                  <p className="mt-1 text-xs text-rose-400">{fieldErrors.environment}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="inc-severity" className="mb-1.5 block text-xs font-medium text-slate-300">
                  Severity <span className="text-rose-400">*</span>
                </label>
                <select
                  id="inc-severity"
                  value={form.severity}
                  onChange={(e) => updateField('severity', e.target.value)}
                  aria-invalid={Boolean(fieldErrors.severity)}
                  className={inputClass(fieldErrors.severity)}
                >
                  {SEVERITIES.map((sev) => (
                    <option key={sev} value={sev}>
                      {sev} — {SEVERITY_META[sev].title}
                    </option>
                  ))}
                </select>
                {fieldErrors.severity ? (
                  <p className="mt-1 text-xs text-rose-400">{fieldErrors.severity}</p>
                ) : null}
              </div>
            </div>

            <div>
              <label htmlFor="inc-description" className="mb-1.5 block text-xs font-medium text-slate-300">
                Impact &amp; Symptoms <span className="text-rose-400">*</span>
              </label>
              <textarea
                id="inc-description"
                rows={4}
                value={form.description}
                onChange={(e) => updateField('description', e.target.value)}
                placeholder="Describe customer impact, error rates, alerts triggered, and initial diagnostics..."
                aria-invalid={Boolean(fieldErrors.description)}
                className={inputClass(fieldErrors.description)}
              />
              {fieldErrors.description ? (
                <p className="mt-1 text-xs text-rose-400">{fieldErrors.description}</p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="inc-assignee" className="mb-1.5 block text-xs font-medium text-slate-300">
                  Responder Assignee
                </label>
                <select
                  id="inc-assignee"
                  value={form.assignee}
                  onChange={(e) => updateField('assignee', e.target.value)}
                  disabled={loadingOptions && userOptions.length === 0}
                  className={inputClass(fieldErrors.assignee)}
                >
                  <option value="">Unassigned</option>
                  {userOptions.map((u) => {
                    const id = u._id || u.id;
                    return (
                      <option key={id} value={id}>
                        {u.name} ({u.role || 'engineer'})
                      </option>
                    );
                  })}
                </select>
                {fieldErrors.assignee ? (
                  <p className="mt-1 text-xs text-rose-400">{fieldErrors.assignee}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="inc-runbook" className="mb-1.5 block text-xs font-medium text-slate-300">
                  Linked Runbook
                </label>
                <select
                  id="inc-runbook"
                  value={form.linkedRunbook}
                  onChange={(e) => updateField('linkedRunbook', e.target.value)}
                  disabled={loadingOptions && runbookOptions.length === 0}
                  className={inputClass(fieldErrors.linkedRunbook)}
                >
                  <option value="">None linked</option>
                  {runbookOptions.map((rb) => {
                    const id = rb._id || rb.id;
                    return (
                      <option key={id} value={id}>
                        {rb.title} · {rb.service}
                      </option>
                    );
                  })}
                </select>
                {fieldErrors.linkedRunbook ? (
                  <p className="mt-1 text-xs text-rose-400">{fieldErrors.linkedRunbook}</p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-slate-800 pt-4">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-lg border border-slate-700 bg-slate-800/80 px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
              <span>
                {submitting
                  ? isEdit
                    ? 'Saving Changes...'
                    : 'Declaring...'
                  : isEdit
                    ? 'Save Changes'
                    : 'Declare Incident'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
