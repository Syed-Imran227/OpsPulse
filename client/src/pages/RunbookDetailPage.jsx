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
          className="rounded border border-slate-800 bg-slate-950 px-1.5 py-0.5 font-mono text-[12px] text-cyan-200"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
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
    return <p className="text-xs text-slate-400">No playbook documentation provided.</p>;
  }

  return (
    <div className="space-y-4 text-sm leading-relaxed text-slate-300">
      {blocks.map((block, idx) => {
        if (block.type === 'h1') {
          return (
            <h2
              key={idx}
              className="border-b border-slate-800/80 pb-2 text-base font-bold tracking-tight text-white"
            >
              {renderInlineMarkdown(block.text)}
            </h2>
          );
        }
        if (block.type === 'h2') {
          return (
            <h3
              key={idx}
              className="pt-1 text-sm font-semibold tracking-tight text-white"
            >
              {renderInlineMarkdown(block.text)}
            </h3>
          );
        }
        if (block.type === 'h3') {
          return (
            <h4 key={idx} className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
              {renderInlineMarkdown(block.text)}
            </h4>
          );
        }
        if (block.type === 'ul') {
          return (
            <ul key={idx} className="list-disc space-y-1.5 pl-5 text-slate-300 marker:text-cyan-400">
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
              className="overflow-hidden rounded-lg border border-slate-800 bg-slate-950"
            >
              {block.lang ? (
                <div className="border-b border-slate-800/80 bg-slate-900/70 px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-slate-400">
                  {block.lang}
                </div>
              ) : null}
              <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-cyan-200">
                <code>{block.content}</code>
              </pre>
            </div>
          );
        }
        return (
          <p key={idx} className="text-sm leading-relaxed text-slate-300">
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
        <div className="h-4 w-40 animate-pulse rounded bg-slate-800" />
        <div className="h-44 animate-pulse rounded-xl border border-slate-800 bg-slate-900/70" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="h-72 animate-pulse rounded-xl border border-slate-800 bg-slate-900/70 lg:col-span-7" />
          <div className="h-72 animate-pulse rounded-xl border border-slate-800 bg-slate-900/70 lg:col-span-5" />
        </div>
      </div>
    );
  }

  if (error || !runbook) {
    return (
      <div className="space-y-6">
        <Link
          to="/runbooks"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 hover:text-cyan-300"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Runbook Library</span>
        </Link>

        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-5 text-sm text-rose-200 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" aria-hidden="true" />
            <div>
              <p className="font-semibold text-rose-100">Unable to load runbook</p>
              <p className="mt-1 text-xs text-rose-200/90">
                {error || 'The requested runbook could not be found.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fetchRunbookDetail()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 py-1.5 text-xs font-medium text-rose-100 hover:bg-rose-500/30"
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
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
        <Link
          to="/runbooks"
          className="inline-flex items-center gap-1.5 font-medium text-cyan-400 transition-colors hover:text-cyan-300"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Runbook Library</span>
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
        <span className="truncate font-medium text-slate-200">{runbook.title}</span>
      </nav>

      {/* Delete error banner */}
      {deleteError ? (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          <span>{deleteError}</span>
        </div>
      ) : null}

      {/* Runbook Header Card */}
      <section className="rounded-xl border border-slate-800/90 bg-slate-900/85 p-6 shadow-sm">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <SeverityBadge severity={runbook.severityScope} size="md" showTitle />
              <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-950 px-2.5 py-1 font-mono text-xs font-medium text-cyan-300">
                <Server className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>{runbook.service}</span>
              </span>
            </div>

            <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
              {runbook.title}
            </h1>

            <p className="max-w-3xl text-sm leading-relaxed text-slate-300">{runbook.summary}</p>

            {tags.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded border border-slate-800 bg-slate-950/90 px-2 py-0.5 font-mono text-[11px] text-slate-300"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <User className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                <span>
                  Author:{' '}
                  <strong className="font-medium text-slate-200">
                    {runbook.createdBy?.name || 'System'}
                  </strong>
                </span>
              </span>
              <span
                className="inline-flex items-center gap-1.5 font-mono"
                title={formatDateTime(runbook.updatedAt || runbook.createdAt)}
              >
                <Clock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-700"
            >
              <Pencil className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
              <span>Edit Runbook</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setDeleteOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-300 transition-colors hover:bg-rose-500/20"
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
        <section className="rounded-xl border border-slate-800/90 bg-slate-900/85 p-5 lg:col-span-7">
          <div className="flex flex-col gap-3 border-b border-slate-800/80 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                  <ListChecks className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                  <span>Remediation Checklist</span>
                </h2>
                <span className="rounded border border-slate-700/80 bg-slate-950 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-400">
                  Local session progress
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Check off completed steps during your active triage session (stored locally in this browser tab).
              </p>
            </div>

            {orderedChecklist.length > 0 ? (
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs font-semibold text-cyan-300">
                  {checkedCount} / {orderedChecklist.length} steps checked
                </span>
                {checkedCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => setCheckedSteps({})}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-950 px-2 py-1 text-[11px] text-slate-300 transition-colors hover:border-slate-700 hover:text-white"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {orderedChecklist.length > 0 ? (
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-950">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  progressPct === 100 ? 'bg-emerald-400' : 'bg-cyan-400'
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
                    className={`rounded-xl border p-4 transition-colors ${
                      isChecked
                        ? 'border-emerald-500/35 bg-emerald-500/5'
                        : 'border-slate-800 bg-slate-950/60'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        id={`checklist-step-${stepKey}`}
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleToggleStep(stepKey)}
                        className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-700 bg-slate-900 accent-cyan-500"
                      />

                      <div className="min-w-0 flex-1 space-y-2.5">
                        <label
                          htmlFor={`checklist-step-${stepKey}`}
                          className="flex cursor-pointer flex-wrap items-center gap-2 text-sm font-medium"
                        >
                          <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-cyan-300">
                            #{step.stepOrder ?? index + 1}
                          </span>
                          <span
                            className={
                              isChecked ? 'text-slate-400 line-through' : 'text-slate-100'
                            }
                          >
                            {step.title}
                          </span>
                        </label>

                        {step.command ? (
                          <div className="flex items-start justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950 p-3">
                            <pre className="min-w-0 flex-1 overflow-x-auto font-mono text-xs leading-relaxed text-cyan-200">
                              <code>{step.command}</code>
                            </pre>

                            <button
                              type="button"
                              onClick={() => handleCopyCommand(stepKey, step.command)}
                              aria-label={`Copy command for step ${step.stepOrder ?? index + 1}`}
                              className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
                                isCopied
                                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                  : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 hover:text-white'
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
        <section className="rounded-xl border border-slate-800/90 bg-slate-900/85 p-5 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <BookOpen className="h-4 w-4 text-cyan-400" aria-hidden="true" />
              <span>Playbook Guide</span>
            </h2>
            <span className="font-mono text-[11px] text-slate-500">Markdown</span>
          </div>

          <div className="mt-4">
            <SafeMarkdownGuide content={runbook.markdownBody} />
          </div>
        </section>
      </div>

      {/* Linked Incidents */}
      <section className="rounded-xl border border-slate-800/90 bg-slate-900/85">
        <div className="flex flex-col gap-2 border-b border-slate-800/80 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Linked Incidents ({linkedIncidents.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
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
                <tr className="border-b border-slate-800/80 bg-slate-950/60 font-mono text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="px-5 py-3 font-medium">Incident</th>
                  <th className="px-4 py-3 font-medium">Severity</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">SLA Target</th>
                  <th className="px-5 py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {linkedIncidents.map((inc) => {
                  const incId = inc._id || inc.id;
                  return (
                    <tr
                      key={incId || inc.incidentKey}
                      onClick={() => incId && navigate(`/incidents/${incId}`)}
                      className="cursor-pointer transition-colors hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-cyan-300">
                            {inc.incidentKey || 'INC'}
                          </span>
                          <Link
                            to={`/incidents/${incId}`}
                            onClick={(e) => e.stopPropagation()}
                            className="line-clamp-1 font-medium text-slate-100 hover:text-cyan-300"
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
                          className="inline-flex items-center gap-1 text-xs font-medium text-cyan-400 hover:text-cyan-300"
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
