import { ArrowLeft, Clock, FileText } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';

export function IncidentDetailPage() {
  const { id } = useParams();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 hover:text-cyan-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Command Center</span>
          </Link>
          <div className="mt-2 flex items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-white">Incident Workspace</h1>
            <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-xs text-cyan-300">
              {id}
            </span>
          </div>
        </div>

        <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 font-mono text-[11px] font-semibold uppercase text-amber-300">
          Day-2 Detail View
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-800/80 bg-slate-900/60 p-5 lg:col-span-2">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <Clock className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            <span>Timeline &amp; Status Transitions</span>
          </div>
          <EmptyState
            compact
            icon={FileText}
            title="Incident Timeline & Remediation — Day 2 Coming Next"
            description="This structured workspace will render live status transition controls, resolution summary forms, linked runbook checklists, and the chronological IncidentEvent feed."
          />
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-slate-900/60 p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            SLA &amp; Metadata Panel
          </h2>
          <div className="mt-4 space-y-3 font-mono text-xs text-slate-400">
            <div className="flex justify-between border-b border-slate-800/70 pb-2">
              <span>Record ID</span>
              <span className="text-slate-200">{id}</span>
            </div>
            <div className="flex justify-between border-b border-slate-800/70 pb-2">
              <span>Ack Target</span>
              <span className="text-slate-500">Day-2</span>
            </div>
            <div className="flex justify-between border-b border-slate-800/70 pb-2">
              <span>Resolve Target</span>
              <span className="text-slate-500">Day-2</span>
            </div>
            <div className="flex justify-between">
              <span>Linked Runbook</span>
              <span className="text-slate-500">Day-2</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
