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
    iconClass: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300',
    badgeClass: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300',
  },
  status_changed: {
    label: 'Status',
    Icon: ArrowRightLeft,
    iconClass: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
    badgeClass: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  },
  severity_changed: {
    label: 'Severity',
    Icon: AlertTriangle,
    iconClass: 'border-orange-500/40 bg-orange-500/15 text-orange-300',
    badgeClass: 'border-orange-500/30 bg-orange-500/10 text-orange-300',
  },
  note_added: {
    label: 'Triage Note',
    Icon: MessageSquare,
    iconClass: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
    badgeClass: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
  },
  runbook_linked: {
    label: 'Runbook',
    Icon: BookOpen,
    iconClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
    badgeClass: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  },
  assigned: {
    label: 'Assignment',
    Icon: UserCheck,
    iconClass: 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300',
    badgeClass: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300',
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
    <section className="rounded-xl border border-slate-800/90 bg-slate-900/85 p-5">
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-3.5">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-white">Incident Timeline</h2>
        </div>
        <span className="font-mono text-xs text-slate-400">
          {orderedEvents.length} {orderedEvents.length === 1 ? 'event' : 'events'}
        </span>
      </div>

      {orderedEvents.length === 0 ? (
        <p className="py-6 text-center text-xs text-slate-400">
          No timeline activity recorded yet.
        </p>
      ) : (
        <ol className="relative mt-5 space-y-5 before:absolute before:top-2 before:bottom-2 before:left-4 before:w-px before:bg-slate-800">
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

                <div className="min-w-0 flex-1 rounded-xl border border-slate-800/80 bg-slate-950/60 px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-800 font-mono text-[10px] font-semibold text-slate-200">
                        {getInitials(ev.actor?.name)}
                      </span>
                      <span className="text-xs font-medium text-slate-200">{actorName}</span>
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    </div>

                    <time
                      dateTime={ev.createdAt}
                      title={formatDateTime(ev.createdAt)}
                      className="font-mono text-[11px] text-slate-400"
                    >
                      {formatRelativeTime(ev.createdAt)} · {formatDateTime(ev.createdAt)}
                    </time>
                  </div>

                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-200">
                    {ev.message}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {onAddNote ? (
        <form onSubmit={handleSubmit} className="mt-6 border-t border-slate-800/80 pt-4">
          <label htmlFor="triage-note-input" className="mb-2 block text-xs font-semibold text-slate-300">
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
            className={`w-full rounded-lg border bg-slate-950/90 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 transition-colors focus:outline-none ${
              noteError
                ? 'border-rose-500/60 focus:border-rose-400'
                : 'border-slate-800 focus:border-cyan-500/60'
            }`}
          />

          {noteError ? <p className="mt-1.5 text-xs text-rose-400">{noteError}</p> : null}

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] text-slate-500">Ctrl+Enter to post</span>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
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
