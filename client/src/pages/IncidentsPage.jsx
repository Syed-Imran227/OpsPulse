import { AlertTriangle, ArrowLeft, Filter, PlusCircle, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';

export function IncidentsPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
              Incident Queue
            </h1>
            <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-amber-300">
              Day-2 Module
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Search, filter, declare new incidents, and manage SLA transitions.
          </p>
        </div>

        <button
          type="button"
          disabled
          className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-3.5 py-2 text-xs font-medium text-slate-400"
        >
          <PlusCircle className="h-4 w-4" aria-hidden="true" />
          <span>Declare Incident (Day 2)</span>
        </button>
      </div>

      {/* Filter Bar Shell */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-800/80 bg-slate-900/60 p-4 sm:grid-cols-4">
        <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs text-slate-500 sm:col-span-2">
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Search incident key, title, or service... (Day-2 coming next)</span>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs text-slate-500">
          <Filter className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Severity: All</span>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs text-slate-500">
          <Filter className="h-3.5 w-3.5" aria-hidden="true" />
          <span>SLA State: All</span>
        </div>
      </div>

      <EmptyState
        icon={AlertTriangle}
        title="Full Incident Console — Day 2 Coming Next"
        description="Day 1 includes live KPI metrics and the 6-row Recent Incident Queue on the Command Center. Full filterable table, incident creation modal, and status/SLA workflows arrive in Day 2."
        action={
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Command Center</span>
          </Link>
        }
      />
    </div>
  );
}
