import { useEffect, useId, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Loader2,
  Plus,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { createRunbook, updateRunbook } from '../api/runbooksApi';
import { SEVERITY_META } from '../utils/formatters';

const SEVERITIES = ['SEV-1', 'SEV-2', 'SEV-3', 'SEV-4'];

let nextStepCounter = 1;
function createStepUid() {
  nextStepCounter += 1;
  return `step-${nextStepCounter}`;
}

function parseTags(raw) {
  if (!raw) return [];
  const seen = new Set();
  const tags = [];
  raw.split(',').forEach((segment) => {
    const trimmed = segment.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      tags.push(trimmed);
    }
  });
  return tags;
}

function buildInitialChecklist(runbook) {
  if (!Array.isArray(runbook?.checklist) || runbook.checklist.length === 0) {
    return [];
  }
  return [...runbook.checklist]
    .sort((a, b) => (a.stepOrder ?? 0) - (b.stepOrder ?? 0))
    .map((step) => ({
      uid: createStepUid(),
      title: step?.title || '',
      command: step?.command || '',
    }));
}

export function RunbookFormModal({ open, runbook = null, onClose, onSaved }) {
  const titleId = useId();
  const isEdit = Boolean(runbook && (runbook._id || runbook.id));

  const [title, setTitle] = useState('');
  const [service, setService] = useState('');
  const [severityScope, setSeverityScope] = useState('SEV-2');
  const [summary, setSummary] = useState('');
  const [markdownBody, setMarkdownBody] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [checklist, setChecklist] = useState([]);

  const [fieldErrors, setFieldErrors] = useState({});
  const [stepErrors, setStepErrors] = useState({});
  const [apiError, setApiError] = useState(null);
  const [apiDetails, setApiDetails] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(runbook?.title || '');
    setService(runbook?.service || '');
    setSeverityScope(SEVERITIES.includes(runbook?.severityScope) ? runbook.severityScope : 'SEV-2');
    setSummary(runbook?.summary || '');
    setMarkdownBody(runbook?.markdownBody || '');
    setTagsInput(Array.isArray(runbook?.tags) ? runbook.tags.join(', ') : '');
    setChecklist(buildInitialChecklist(runbook));
    setFieldErrors({});
    setStepErrors({});
    setApiError(null);
    setApiDetails([]);
  }, [open, runbook]);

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

  const clearFieldError = (key) => {
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: null }));
    }
  };

  const handleAddStep = () => {
    setChecklist((prev) => [...prev, { uid: createStepUid(), title: '', command: '' }]);
  };

  const handleUpdateStep = (uid, key, value) => {
    setChecklist((prev) =>
      prev.map((step) => (step.uid === uid ? { ...step, [key]: value } : step)),
    );
    if (stepErrors[uid]?.[key]) {
      setStepErrors((prev) => ({
        ...prev,
        [uid]: { ...prev[uid], [key]: null },
      }));
    }
  };

  const handleRemoveStep = (uid) => {
    setChecklist((prev) => prev.filter((step) => step.uid !== uid));
    setStepErrors((prev) => {
      if (!prev[uid]) return prev;
      const next = { ...prev };
      delete next[uid];
      return next;
    });
  };

  const handleMoveStep = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= checklist.length) return;
    setChecklist((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  };

  const validate = () => {
    const nextFieldErrors = {};
    const nextStepErrors = {};

    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 3) {
      nextFieldErrors.title = 'Title must be at least 3 characters.';
    } else if (trimmedTitle.length > 200) {
      nextFieldErrors.title = 'Title cannot exceed 200 characters.';
    }

    const trimmedService = service.trim();
    if (trimmedService.length < 2) {
      nextFieldErrors.service = 'Service must be at least 2 characters.';
    } else if (trimmedService.length > 100) {
      nextFieldErrors.service = 'Service cannot exceed 100 characters.';
    }

    if (!SEVERITIES.includes(severityScope)) {
      nextFieldErrors.severityScope = 'Select a valid severity scope.';
    }

    const trimmedSummary = summary.trim();
    if (trimmedSummary.length < 5) {
      nextFieldErrors.summary = 'Summary must be at least 5 characters.';
    } else if (trimmedSummary.length > 600) {
      nextFieldErrors.summary = 'Summary cannot exceed 600 characters.';
    }

    const trimmedBody = markdownBody.trim();
    if (trimmedBody.length < 10) {
      nextFieldErrors.markdownBody = 'Runbook body must be at least 10 characters.';
    }

    const parsedTags = parseTags(tagsInput);
    const overlongTag = parsedTags.find((tag) => tag.length > 50);
    if (overlongTag) {
      nextFieldErrors.tags = `Tag "${overlongTag.slice(0, 20)}..." exceeds 50 characters.`;
    }

    checklist.forEach((step) => {
      const errorsForStep = {};
      const stepTitle = step.title.trim();
      const stepCommand = step.command.trim();

      if (!stepTitle) {
        errorsForStep.title = 'Checklist step title is required.';
      } else if (stepTitle.length > 200) {
        errorsForStep.title = 'Step title cannot exceed 200 characters.';
      }

      if (stepCommand.length > 1000) {
        errorsForStep.command = 'Command cannot exceed 1000 characters.';
      }

      if (Object.keys(errorsForStep).length > 0) {
        nextStepErrors[step.uid] = errorsForStep;
      }
    });

    setFieldErrors(nextFieldErrors);
    setStepErrors(nextStepErrors);

    return Object.keys(nextFieldErrors).length === 0 && Object.keys(nextStepErrors).length === 0;
  };

  const applyServerValidationDetails = (details) => {
    if (!Array.isArray(details) || details.length === 0) return;

    const nextFieldErrors = {};
    const nextStepErrors = {};
    const unmapped = [];

    details.forEach((item) => {
      const path = String(item?.path || '');
      const message = item?.message || 'Invalid value';

      if (['title', 'service', 'severityScope', 'summary', 'markdownBody'].includes(path)) {
        nextFieldErrors[path] = message;
        return;
      }
      if (path === 'tags' || path.startsWith('tags.')) {
        nextFieldErrors.tags = message;
        return;
      }
      const checklistMatch = path.match(/^checklist\.(\d+)\.(title|command)$/);
      if (checklistMatch) {
        const idx = Number(checklistMatch[1]);
        const prop = checklistMatch[2];
        const targetStep = checklist[idx];
        if (targetStep) {
          nextStepErrors[targetStep.uid] = {
            ...(nextStepErrors[targetStep.uid] || {}),
            [prop]: message,
          };
          return;
        }
      }
      unmapped.push(message);
    });

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...nextFieldErrors }));
    }
    if (Object.keys(nextStepErrors).length > 0) {
      setStepErrors((prev) => ({ ...prev, ...nextStepErrors }));
    }
    setApiDetails(unmapped);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setApiError(null);
    setApiDetails([]);

    if (!validate()) return;

    const payload = {
      title: title.trim(),
      service: service.trim(),
      severityScope,
      summary: summary.trim(),
      markdownBody: markdownBody.trim(),
      tags: parseTags(tagsInput),
      checklist: checklist.map((step, index) => ({
        stepOrder: index + 1,
        title: step.title.trim(),
        command: step.command.trim(),
      })),
    };

    setSubmitting(true);
    try {
      const runbookId = runbook?._id || runbook?.id;
      const response = isEdit
        ? await updateRunbook(runbookId, payload)
        : await createRunbook(payload);

      const saved = response?.runbook || response;
      onSaved?.(saved, isEdit);
      onClose?.();
    } catch (err) {
      setApiError(err?.message || 'Unable to save runbook. Please review your input and retry.');
      applyServerValidationDetails(err?.details);
    } finally {
      setSubmitting(false);
    }
  };

  const previewTags = parseTags(tagsInput);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        className="fixed inset-0 bg-zinc-950/40 backdrop-blur-[1px]"
        onClick={() => {
          if (!submitting) onClose?.();
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[calc(100vh-2rem)] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-600">
              <BookOpen className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h2 id={titleId} className="text-base font-semibold tracking-tight text-zinc-900">
                {isEdit ? 'Edit Operational Runbook' : 'Create Operational Runbook'}
              </h2>
              <p className="text-xs text-zinc-600">
                Define diagnostic guidance, CLI remediation steps, and severity scope.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-50"
          >
            <X className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {apiError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                <div>
                  <p className="font-medium text-rose-800">{apiError}</p>
                  {apiDetails.length > 0 ? (
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-rose-700">
                      {apiDetails.map((detail, idx) => (
                        <li key={idx}>{detail}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* Title */}
            <div>
              <label htmlFor="rb-title" className="mb-1.5 block text-xs font-medium text-zinc-700">
                Runbook Title <span className="text-rose-600">*</span>
              </label>
              <input
                id="rb-title"
                name="title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  clearFieldError('title');
                }}
                placeholder="e.g., Redis Cluster Failover & Connection Storm Recovery"
                aria-invalid={Boolean(fieldErrors.title)}
                className={`w-full rounded-md border bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none ${
                  fieldErrors.title
                    ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15'
                    : 'border-zinc-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15'
                }`}
              />
              {fieldErrors.title ? (
                <p className="mt-1.5 text-xs text-rose-600">{fieldErrors.title}</p>
              ) : null}
            </div>

            {/* Service & Severity Scope */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="rb-service" className="mb-1.5 block text-xs font-medium text-zinc-700">
                  Target Service <span className="text-rose-600">*</span>
                </label>
                <input
                  id="rb-service"
                  name="service"
                  type="text"
                  value={service}
                  onChange={(e) => {
                    setService(e.target.value);
                    clearFieldError('service');
                  }}
                  placeholder="e.g., session-cache, payments-api"
                  aria-invalid={Boolean(fieldErrors.service)}
                  className={`w-full rounded-md border bg-white px-3.5 py-2.5 font-mono text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none ${
                    fieldErrors.service
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15'
                      : 'border-zinc-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15'
                  }`}
                />
                {fieldErrors.service ? (
                  <p className="mt-1.5 text-xs text-rose-600">{fieldErrors.service}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="rb-severity" className="mb-1.5 block text-xs font-medium text-zinc-700">
                  Severity Scope <span className="text-rose-600">*</span>
                </label>
                <select
                  id="rb-severity"
                  name="severityScope"
                  value={severityScope}
                  onChange={(e) => {
                    setSeverityScope(e.target.value);
                    clearFieldError('severityScope');
                  }}
                  className="w-full rounded-md border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 focus:outline-none"
                >
                  {SEVERITIES.map((sev) => (
                    <option key={sev} value={sev}>
                      {sev} — {SEVERITY_META[sev]?.title}
                    </option>
                  ))}
                </select>
                {fieldErrors.severityScope ? (
                  <p className="mt-1.5 text-xs text-rose-600">{fieldErrors.severityScope}</p>
                ) : null}
              </div>
            </div>

            {/* Summary */}
            <div>
              <label htmlFor="rb-summary" className="mb-1.5 block text-xs font-medium text-zinc-700">
                Operational Summary <span className="text-rose-600">*</span>
              </label>
              <textarea
                id="rb-summary"
                name="summary"
                rows={2}
                value={summary}
                onChange={(e) => {
                  setSummary(e.target.value);
                  clearFieldError('summary');
                }}
                placeholder="When to use this playbook and the primary recovery objective..."
                aria-invalid={Boolean(fieldErrors.summary)}
                className={`w-full rounded-md border bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none ${
                  fieldErrors.summary
                    ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15'
                    : 'border-zinc-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15'
                }`}
              />
              {fieldErrors.summary ? (
                <p className="mt-1.5 text-xs text-rose-600">{fieldErrors.summary}</p>
              ) : null}
            </div>

            {/* Tags */}
            <div>
              <label htmlFor="rb-tags" className="mb-1.5 block text-xs font-medium text-zinc-700">
                Tags <span className="font-normal text-zinc-500">(comma-separated)</span>
              </label>
              <input
                id="rb-tags"
                name="tags"
                type="text"
                value={tagsInput}
                onChange={(e) => {
                  setTagsInput(e.target.value);
                  clearFieldError('tags');
                }}
                placeholder="redis, cache, failover, sev-1"
                aria-invalid={Boolean(fieldErrors.tags)}
                className={`w-full rounded-md border bg-white px-3.5 py-2.5 font-mono text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none ${
                  fieldErrors.tags
                    ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15'
                    : 'border-zinc-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15'
                }`}
              />
              {fieldErrors.tags ? (
                <p className="mt-1.5 text-xs text-rose-600">{fieldErrors.tags}</p>
              ) : previewTags.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {previewTags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-mono text-[11px] text-zinc-600"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Playbook Markdown Guide */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="rb-markdown" className="text-xs font-medium text-zinc-700">
                  Playbook Guide (Markdown) <span className="text-rose-600">*</span>
                </label>
                <span className="font-mono text-[11px] text-zinc-500">
                  Supports ## headings, - lists, `code`, ```fences```
                </span>
              </div>
              <textarea
                id="rb-markdown"
                name="markdownBody"
                rows={6}
                value={markdownBody}
                onChange={(e) => {
                  setMarkdownBody(e.target.value);
                  clearFieldError('markdownBody');
                }}
                placeholder={`## Detection Signals\n- High error rate or saturated pool\n\n## Recovery Strategy\nVerify replica lag before rolling pods.`}
                aria-invalid={Boolean(fieldErrors.markdownBody)}
                className={`w-full rounded-md border bg-white px-3.5 py-2.5 font-mono text-xs leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:outline-none ${
                  fieldErrors.markdownBody
                    ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15'
                    : 'border-zinc-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15'
                }`}
              />
              {fieldErrors.markdownBody ? (
                <p className="mt-1.5 text-xs text-rose-600">{fieldErrors.markdownBody}</p>
              ) : null}
            </div>

            {/* Dynamic Ordered Remediation Checklist */}
            <div className="rounded-lg border border-zinc-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-900">
                    <Terminal className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                    <span>Remediation Checklist ({checklist.length})</span>
                  </h3>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    Ordered diagnostic actions and copy-ready CLI commands.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleAddStep}
                  className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Step</span>
                </button>
              </div>

              {checklist.length === 0 ? (
                <p className="mt-3 rounded-lg border border-dashed border-zinc-300 bg-zinc-50 px-3 py-4 text-center text-xs text-zinc-500">
                  No checklist steps added yet. Click &ldquo;Add Step&rdquo; to attach ordered CLI commands.
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  {checklist.map((step, index) => {
                    const errForStep = stepErrors[step.uid] || {};
                    return (
                      <div
                        key={step.uid}
                        className="rounded-lg border border-zinc-200 bg-zinc-50 p-3"
                      >
                        <div className="mb-2.5 flex items-center justify-between gap-2">
                          <span className="rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-700">
                            Step {index + 1}
                          </span>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleMoveStep(index, -1)}
                              disabled={index === 0}
                              aria-label={`Move step ${index + 1} up`}
                              title="Move Up"
                              className="rounded-md border border-zinc-200 bg-white p-1 text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-35"
                            >
                              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveStep(index, 1)}
                              disabled={index === checklist.length - 1}
                              aria-label={`Move step ${index + 1} down`}
                              title="Move Down"
                              className="rounded-md border border-zinc-200 bg-white p-1 text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-35"
                            >
                              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveStep(step.uid)}
                              aria-label={`Remove step ${index + 1}`}
                              title="Remove Step"
                              className="rounded-md border border-rose-200 bg-rose-50 p-1 text-rose-700 transition-colors hover:bg-rose-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <div className="space-y-2.5">
                          <div>
                            <label
                              htmlFor={`${step.uid}-title`}
                              className="mb-1 block text-[11px] font-medium text-zinc-600"
                            >
                              Step Title <span className="text-rose-600">*</span>
                            </label>
                            <input
                              id={`${step.uid}-title`}
                              type="text"
                              value={step.title}
                              onChange={(e) => handleUpdateStep(step.uid, 'title', e.target.value)}
                              placeholder="e.g., Inspect shard replication lag and memory saturation"
                              aria-invalid={Boolean(errForStep.title)}
                              className={`w-full rounded-md border bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none ${
                                errForStep.title
                                  ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15'
                                  : 'border-zinc-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15'
                              }`}
                            />
                            {errForStep.title ? (
                              <p className="mt-1 text-[11px] text-rose-600">{errForStep.title}</p>
                            ) : null}
                          </div>

                          <div>
                            <label
                              htmlFor={`${step.uid}-command`}
                              className="mb-1 block text-[11px] font-medium text-zinc-600"
                            >
                              CLI Command <span className="text-zinc-500">(optional)</span>
                            </label>
                            <textarea
                              id={`${step.uid}-command`}
                              rows={2}
                              value={step.command}
                              onChange={(e) => handleUpdateStep(step.uid, 'command', e.target.value)}
                              placeholder="e.g., kubectl rollout restart deployment/auth-gateway -n prod"
                              aria-invalid={Boolean(errForStep.command)}
                              className={`w-full rounded-md border bg-white px-3 py-2 font-mono text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none ${
                                errForStep.command
                                  ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15'
                                  : 'border-zinc-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15'
                              }`}
                            />
                            {errForStep.command ? (
                              <p className="mt-1 text-[11px] text-rose-600">{errForStep.command}</p>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Modal Footer */}
          <div className="flex items-center justify-end gap-2.5 border-t border-zinc-200 bg-zinc-50 px-6 py-4">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-md border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
              <span>
                {submitting
                  ? isEdit
                    ? 'Saving Changes...'
                    : 'Creating Runbook...'
                  : isEdit
                    ? 'Save Changes'
                    : 'Create Runbook'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default RunbookFormModal;
