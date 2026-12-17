import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronRight,
  Clock,
  Copy,
  ListChecks,
  Pencil,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldCheck,
  Terminal,
  Trash2,
  User,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { deleteRunbook, getRunbook } from '../api/runbooksApi';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { RunbookFormModal } from '../components/RunbookFormModal';
import { SeverityBadge } from '../components/SeverityBadge';
import { SlaTimerBadge } from '../components/SlaTimerBadge';
import { StatusBadge } from '../components/StatusBadge';
import { formatDateTime, formatRelativeTime } from '../utils/formatters';

function renderInlineMarkdown(text) {
  if (!text) return null;
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return tokens.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={idx}
          className="rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[12px] text-zinc-800"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return (
        <strong key={idx} className="font-semibold text-zinc-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

function parseMarkdownBlocks(markdown) {
  if (!markdown || typeof markdown !== 'string') return [];

  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && lines[i].trim().startsWith('```')) {
        i += 1;
      }
      blocks.push({ type: 'code', lang, content: codeLines.join('\n') });
      continue;
    }

    if (trimmed.startsWith('### ')) {
      blocks.push({ type: 'h3', text: trimmed.slice(4).trim() });
      i += 1;
      continue;
    }

    if (trimmed.startsWith('## ')) {
      blocks.push({ type: 'h2', text: trimmed.slice(3).trim() });
      i += 1;
      continue;
    }

    if (trimmed.startsWith('# ')) {
      blocks.push({ type: 'h1', text: trimmed.slice(2).trim() });
      i += 1;
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    const paragraphLines = [];
    while (i < lines.length) {
      const current = lines[i].trim();
      if (
        !current ||
        current.startsWith('```') ||
        current.startsWith('# ') ||
        current.startsWith('## ') ||
        current.startsWith('### ') ||
        /^[-*]\s+/.test(current)
      ) {
        break;
      }
      paragraphLines.push(current);
      i += 1;
    }
    if (paragraphLines.length > 0) {
      blocks.push({ type: 'p', text: paragraphLines.join(' ') });
    }
  }

  return blocks;
}

function SafeMarkdownGuide({ content }) {
  const blocks = useMemo(() => parseMarkdownBlocks(content), [content]);

  if (blocks.length === 0) {
    return <p className="text-xs text-zinc-500">No playbook documentation provided.</p>;
  }

  return (
    <div className="space-y-4 text-sm leading-relaxed text-zinc-700">
      {blocks.map((block, idx) => {
        if (block.type === 'h1') {
          return (
            <h2
              key={idx}
              className="border-b border-zinc-200 pb-2 text-base font-semibold tracking-tight text-zinc-900"
            >
              {renderInlineMarkdown(block.text)}
            </h2>
          );
        }
        if (block.type === 'h2') {
          return (
            <h3
              key={idx}
              className="pt-1 text-sm font-semibold tracking-tight text-zinc-900"
            >
              {renderInlineMarkdown(block.text)}
            </h3>
          );
        }
        if (block.type === 'h3') {
          return (
            <h4 key={idx} className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              {renderInlineMarkdown(block.text)}
            </h4>
          );
        }
        if (block.type === 'ul') {
          return (
            <ul key={idx} className="list-disc space-y-1.5 pl-5 text-zinc-700 marker:text-indigo-500">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx}>{renderInlineMarkdown(item)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === 'code') {
          return (
            <div
              key={idx}
              className="overflow-hidden rounded-md border border-zinc-800 bg-zinc-900"
            >
              {block.lang ? (
                <div className="border-b border-zinc-800 bg-zinc-950/60 px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                  {block.lang}
                </div>
              ) : null}
              <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-zinc-100">
                <code>{block.content}</code>
              </pre>
            </div>
          );
        }
        return (
          <p key={idx} className="text-sm leading-relaxed text-zinc-700">
            {renderInlineMarkdown(block.text)}
          </p>
        );
      })}
    </div>
  );
}

async function copyText(text) {
  if (navigator?.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand('copy');
  document.body.removeChild(textarea);
}

export function RunbookDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [runbook, setRunbook] = useState(null);
  const [linkedIncidents, setLinkedIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [checkedSteps, setCheckedSteps] = useState({});
  const [copiedKey, setCopiedKey] = useState(null);
  const copyTimerRef = useRef(null);

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  const fetchRunbookDetail = useCallback(
    async ({ signal } = {}) => {
      setLoading(true);
      setError(null);
      try {
        const data = await getRunbook(id, { signal });
        setRunbook(data?.runbook || data || null);
        setLinkedIncidents(Array.isArray(data?.linkedIncidents) ? data.linkedIncidents : []);
      } catch (err) {
        if (err?.name === 'AbortError') return;
        setError(err?.message || 'Failed to load runbook details.');
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [id],
  );

  useEffect(() => {
    setCheckedSteps({});
    const controller = new AbortController();
    fetchRunbookDetail({ signal: controller.signal });
    return () => controller.abort();
  }, [fetchRunbookDetail]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const orderedChecklist = useMemo(() => {
    if (!Array.isArray(runbook?.checklist)) return [];
    return [...runbook.checklist].sort((a, b) => (a.stepOrder ?? 0) - (b.stepOrder ?? 0));
  }, [runbook?.checklist]);

  const checkedCount = orderedChecklist.reduce((acc, step, index) => {
    const stepKey = `${step.stepOrder ?? index + 1}-${index}`;
    return checkedSteps[stepKey] ? acc + 1 : acc;
  }, 0);

  const progressPct =
    orderedChecklist.length > 0 ? Math.round((checkedCount / orderedChecklist.length) * 100) : 0;

  const handleToggleStep = (stepKey) => {
    setCheckedSteps((prev) => ({
      ...prev,
      [stepKey]: !prev[stepKey],
    }));
  };

  const handleCopyCommand = async (stepKey, command) => {
    try {
      await copyText(command);
      setCopiedKey(stepKey);
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedKey(null);
      }, 2000);
    } catch {
      // Clipboard API may be blocked in restricted environments; fail silently without crashing.
    }
  };

  const handleSaved = (savedRunbook) => {
    if (savedRunbook) {
      setRunbook(savedRunbook);
    } else {
      fetchRunbookDetail();
    }
  };

  const handleDeleteConfirm = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteRunbook(id);
      navigate('/runbooks', { replace: true });
    } catch (err) {
      setDeleteError(err?.message || 'Failed to delete runbook.');
      setDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6" aria-label="Loading runbook">
        <div className="h-4 w-40 animate-pulse rounded bg-zinc-200" />
        <div className="h-44 animate-pulse rounded-lg border border-zinc-200 bg-white" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="h-72 animate-pulse rounded-lg border border-zinc-200 bg-white lg:col-span-7" />
          <div className="h-72 animate-pulse rounded-lg border border-zinc-200 bg-white lg:col-span-5" />
        </div>
      </div>
    );
  }

  if (error || !runbook) {
    return (
      <div className="space-y-6">
        <Link
          to="/runbooks"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Runbook Library</span>
        </Link>

        <div
          role="alert"
          className="flex flex-col gap-3 rounded-lg border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
            <div>
              <p className="font-semibold text-rose-800">Unable to load runbook</p>
              <p className="mt-1 text-xs text-rose-700">
                {error || 'The requested runbook could not be found.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fetchRunbookDetail()}
              className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const tags = Array.isArray(runbook.tags) ? runbook.tags : [];

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
        <Link
          to="/runbooks"
          className="inline-flex items-center gap-1.5 font-medium text-indigo-600 transition-colors hover:text-indigo-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Runbook Library</span>
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
        <span className="truncate font-medium text-zinc-900">{runbook.title}</span>
      </nav>

      {/* Delete error banner */}
      {deleteError ? (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
          <span>{deleteError}</span>
        </div>
      ) : null}

      {/* Runbook Header Card */}
      <section className="rounded-lg border border-zinc-200 bg-white p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <SeverityBadge severity={runbook.severityScope} size="md" showTitle />
              <span className="inline-flex items-center gap-1.5 rounded border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-700">
                <Server className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
                <span>{runbook.service}</span>
              </span>
            </div>

            <h1 className="text-xl font-semibold tracking-tight text-zinc-900 sm:text-2xl">
              {runbook.title}
            </h1>

            <p className="max-w-3xl text-sm leading-relaxed text-zinc-600">{runbook.summary}</p>

            {tags.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-mono text-[11px] text-zinc-600"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-zinc-500">
              <span className="inline-flex items-center gap-1.5">
                <User className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                <span>
                  Author:{' '}
                  <strong className="font-medium text-zinc-800">
                    {runbook.createdBy?.name || 'System'}
                  </strong>
                </span>
              </span>
              <span
                className="inline-flex items-center gap-1.5 font-mono"
                title={formatDateTime(runbook.updatedAt || runbook.createdAt)}
              >
                <Clock className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                <span>
                  Updated {formatRelativeTime(runbook.updatedAt || runbook.createdAt)} (
                  {formatDateTime(runbook.updatedAt || runbook.createdAt)})
                </span>
              </span>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50"
            >
              <Pencil className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
              <span>Edit Runbook</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setDeleteOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Delete Runbook</span>
            </button>
          </div>
        </div>
      </section>

      {/* Main Content Split: Remediation Checklist & Playbook Guide */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Remediation Checklist (Interactive Local Session Progress) */}
        <section className="rounded-lg border border-zinc-200 bg-white p-5 lg:col-span-7">
          <div className="flex flex-col gap-3 border-b border-zinc-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold tracking-tight text-zinc-900">
                  <ListChecks className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  <span>Remediation Checklist</span>
                </h2>
                <span className="rounded border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-mono text-[10px] font-medium text-zinc-600">
                  Local session progress
                </span>
              </div>
              <p className="mt-1 text-xs text-zinc-600">
                Check off completed steps during your active triage session (stored locally in this browser tab).
              </p>
            </div>

            {orderedChecklist.length > 0 ? (
              <div className="flex items-center gap-3">
                <span
                  className={`font-mono text-xs font-semibold ${
                    progressPct === 100 ? 'text-emerald-700' : 'text-indigo-600'
                  }`}
                >
                  {checkedCount} / {orderedChecklist.length} steps checked
                </span>
                {checkedCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => setCheckedSteps({})}
                    className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {orderedChecklist.length > 0 ? (
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  progressPct === 100 ? 'bg-emerald-600' : 'bg-indigo-600'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          ) : null}

          {orderedChecklist.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                compact
                icon={Terminal}
                title="No remediation steps defined"
                description="Edit this runbook to attach ordered diagnostic steps and copy-ready CLI commands."
              />
            </div>
          ) : (
            <ol className="mt-4 space-y-3">
              {orderedChecklist.map((step, index) => {
                const stepKey = `${step.stepOrder ?? index + 1}-${index}`;
                const isChecked = Boolean(checkedSteps[stepKey]);
                const isCopied = copiedKey === stepKey;

                return (
                  <li
                    key={stepKey}
                    className={`rounded-lg border p-4 transition-colors ${
                      isChecked
                        ? 'border-emerald-200 bg-emerald-50/50'
                        : 'border-zinc-200 bg-zinc-50/70'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        id={`checklist-step-${stepKey}`}
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleToggleStep(stepKey)}
                        className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-zinc-300 bg-white accent-indigo-600"
                      />

                      <div className="min-w-0 flex-1 space-y-2.5">
                        <label
                          htmlFor={`checklist-step-${stepKey}`}
                          className="flex cursor-pointer flex-wrap items-center gap-2 text-sm font-medium"
                        >
                          <span
                            className={`rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                              isChecked
                                ? 'border-emerald-200 bg-emerald-100/70 text-emerald-700'
                                : 'border-zinc-200 bg-white text-zinc-700'
                            }`}
                          >
                            #{step.stepOrder ?? index + 1}
                          </span>
                          <span
                            className={
                              isChecked ? 'text-zinc-500 line-through' : 'text-zinc-900'
                            }
                          >
                            {step.title}
                          </span>
                        </label>

                        {step.command ? (
                          <div className="flex items-center justify-between gap-3 rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2">
                            <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap font-mono text-xs leading-relaxed text-zinc-100">
                              {step.command}
                            </code>

                            <button
                              type="button"
                              onClick={() => handleCopyCommand(stepKey, step.command)}
                              aria-label={`Copy command for step ${step.stepOrder ?? index + 1}`}
                              className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
                                isCopied
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-zinc-700 bg-zinc-800 text-zinc-200 hover:border-zinc-600 hover:bg-zinc-700 hover:text-white'
                              }`}
                            >
                              {isCopied ? (
                                <>
                                  <Check className="h-3 w-3" aria-hidden="true" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" aria-hidden="true" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {/* Playbook Guide (Safe Markdown Renderer) */}
        <section className="rounded-lg border border-zinc-200 bg-white p-5 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-zinc-200 pb-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold tracking-tight text-zinc-900">
              <BookOpen className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              <span>Playbook Guide</span>
            </h2>
            <span className="font-mono text-[11px] text-zinc-500">Markdown</span>
          </div>

          <div className="mt-4">
            <SafeMarkdownGuide content={runbook.markdownBody} />
          </div>
        </section>
      </div>

      {/* Linked Incidents */}
      <section className="rounded-lg border border-zinc-200 bg-white">
        <div className="flex flex-col gap-2 border-b border-zinc-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold tracking-tight text-zinc-900">
              Linked Incidents ({linkedIncidents.length})
            </h2>
            <p className="mt-0.5 text-xs text-zinc-600">
              Active and historical incidents referencing this operational runbook.
            </p>
          </div>
        </div>

        {linkedIncidents.length === 0 ? (
          <div className="p-5">
            <EmptyState
              compact
              icon={ShieldCheck}
              title="No linked incidents"
              description="Incidents linked to this runbook will appear here for quick cross-reference."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 font-mono text-[11px] uppercase tracking-wider text-zinc-500">
                  <th className="px-5 py-3 font-medium">Incident</th>
                  <th className="px-4 py-3 font-medium">Severity</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">SLA Target</th>
                  <th className="px-5 py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {linkedIncidents.map((inc) => {
                  const incId = inc._id || inc.id;
                  return (
                    <tr
                      key={incId || inc.incidentKey}
                      onClick={() => incId && navigate(`/incidents/${incId}`)}
                      className="cursor-pointer transition-colors hover:bg-zinc-50"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="shrink-0 whitespace-nowrap rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-800">
                            {inc.incidentKey || 'INC'}
                          </span>
                          <Link
                            to={`/incidents/${incId}`}
                            onClick={(e) => e.stopPropagation()}
                            className="line-clamp-1 font-medium text-zinc-900 hover:text-indigo-600"
                          >
                            {inc.title}
                          </Link>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <SeverityBadge severity={inc.severity} />
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <StatusBadge status={inc.status} />
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <SlaTimerBadge incident={inc} />
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <Link
                          to={`/incidents/${incId}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
                        >
                          <span>Inspect</span>
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Edit Runbook Modal */}
      <RunbookFormModal
        open={editOpen}
        runbook={runbook}
        onClose={() => setEditOpen(false)}
        onSaved={handleSaved}
      />

      {/* Delete Runbook Confirmation */}
      <ConfirmDialog
        open={deleteOpen}
        title="Delete Runbook"
        message={`Delete "${runbook.title}"? Any incidents currently linked to this runbook will be unlinked automatically. This action cannot be undone.`}
        confirmLabel="Delete Runbook"
        cancelLabel="Cancel"
        variant="danger"
        loading={deleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => {
          if (!deleting) setDeleteOpen(false);
        }}
      />
    </div>
  );
}

export default RunbookDetailPage;
