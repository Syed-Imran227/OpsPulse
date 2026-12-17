import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRightLeft,
  BookOpen,
  Clock,
  Loader2,
  MessageSquare,
  Send,
  UserCheck,
} from 'lucide-react';
import { formatDateTime, formatRelativeTime } from '../utils/formatters';

const EVENT_META = {
  created: {
    label: 'Opened',
    Icon: AlertCircle,
    iconClass: 'border-zinc-200 bg-zinc-100 text-zinc-700',
    badgeClass: 'border-zinc-200 bg-zinc-100 text-zinc-700',
  },
  status_changed: {
    label: 'Status',
    Icon: ArrowRightLeft,
    iconClass: 'border-amber-200 bg-amber-50 text-amber-800',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  severity_changed: {
    label: 'Severity',
    Icon: AlertTriangle,
    iconClass: 'border-amber-200 bg-amber-50 text-amber-800',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  note_added: {
    label: 'Triage Note',
    Icon: MessageSquare,
    iconClass: 'border-indigo-200 bg-indigo-50 text-indigo-700',
    badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  },
  runbook_linked: {
    label: 'Runbook',
    Icon: BookOpen,
    iconClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  assigned: {
    label: 'Assignment',
    Icon: UserCheck,
    iconClass: 'border-zinc-200 bg-zinc-100 text-zinc-700',
    badgeClass: 'border-zinc-200 bg-zinc-100 text-zinc-700',
  },
};

function getInitials(name) {
  if (!name) return 'SY';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function TimelineFeed({ events = [], onAddNote }) {
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const orderedEvents = useMemo(() => {
    if (!Array.isArray(events)) return [];
    return [...events].sort((a, b) => {
      const timeA = a?.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b?.createdAt ? new Date(b.createdAt).getTime() : 0;
      return timeA - timeB;
    });
  }, [events]);

  const submitNote = async () => {
    const trimmed = note.trim();
    if (!trimmed) {
      setNoteError('Enter a triage note before posting.');
      return;
    }
    if (trimmed.length > 2000) {
      setNoteError('Triage note cannot exceed 2000 characters.');
      return;
    }
    if (!onAddNote) return;

    setNoteError(null);
    setSubmitting(true);
    try {
      await onAddNote(trimmed);
      setNote('');
    } catch (err) {
      setNoteError(err?.message || 'Failed to post triage note.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    submitNote();
  };

  return (
    <section className="rounded-lg border border-zinc-200 bg-white p-5">
      <div className="flex items-center justify-between border-b border-zinc-200 pb-3.5">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-zinc-500" aria-hidden="true" />
          <h2 className="text-sm font-semibold tracking-tight text-zinc-900">Incident Timeline</h2>
        </div>
        <span className="font-mono text-xs text-zinc-500">
          {orderedEvents.length} {orderedEvents.length === 1 ? 'event' : 'events'}
        </span>
      </div>

      {orderedEvents.length === 0 ? (
        <p className="py-6 text-center text-xs text-zinc-500">
          No timeline activity recorded yet.
        </p>
      ) : (
        <ol className="relative mt-5 space-y-4 before:absolute before:top-2 before:bottom-2 before:left-4 before:w-px before:bg-zinc-200">
          {orderedEvents.map((ev, index) => {
            const meta = EVENT_META[ev.eventType] || EVENT_META.note_added;
            const Icon = meta.Icon;
            const actorName = ev.actor?.name || 'System';
            const key = ev._id || ev.id || `${ev.eventType}-${ev.createdAt}-${index}`;

            return (
              <li key={key} className="relative flex gap-3.5 pl-0.5">
                <div
                  className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${meta.iconClass}`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                </div>

                <div className="min-w-0 flex-1 rounded-lg border border-zinc-200 bg-zinc-50/70 px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full border border-zinc-200 bg-white font-mono text-[10px] font-semibold text-zinc-700">
                        {getInitials(ev.actor?.name)}
                      </span>
                      <span className="text-xs font-medium text-zinc-900">{actorName}</span>
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    </div>

                    <time
                      dateTime={ev.createdAt}
                      title={formatDateTime(ev.createdAt)}
                      className="font-mono text-[11px] text-zinc-500"
                    >
                      {formatRelativeTime(ev.createdAt)} · {formatDateTime(ev.createdAt)}
                    </time>
                  </div>

                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-zinc-700">
                    {ev.message}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {onAddNote ? (
        <form onSubmit={handleSubmit} className="mt-6 border-t border-zinc-200 pt-4">
          <label htmlFor="triage-note-input" className="mb-2 block text-xs font-semibold text-zinc-700">
            Add Triage Note
          </label>
          <textarea
            id="triage-note-input"
            rows={3}
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              if (noteError) setNoteError(null);
            }}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !submitting) {
                e.preventDefault();
                submitNote();
              }
            }}
            placeholder="Share diagnostics, mitigation progress, or handoff context..."
            aria-invalid={Boolean(noteError)}
            className={`w-full rounded-md border bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 transition-colors focus:outline-none focus:ring-2 ${
              noteError
                ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15'
                : 'border-zinc-300 focus:border-indigo-500 focus:ring-indigo-500/15'
            }`}
          />

          {noteError ? <p className="mt-1.5 text-xs text-rose-600">{noteError}</p> : null}

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] text-zinc-500">Ctrl+Enter to post</span>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{submitting ? 'Posting...' : 'Add Triage Note'}</span>
            </button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
