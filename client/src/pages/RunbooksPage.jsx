import { ArrowLeft, BookOpen, PlusCircle, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';

export function RunbooksPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
              Runbook Library
            </h1>
            <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-amber-300">
              Day-2 Module
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Standardized diagnostic playbooks, CLI remediation commands, and severity checklists.
          </p>
        </div>

        <button
          type="button"
          disabled
          className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-3.5 py-2 text-xs font-medium text-slate-400"
        >
          <PlusCircle className="h-4 w-4" aria-hidden="true" />
          <span>New Runbook (Day 2)</span>
        </button>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-slate-800/80 bg-slate-900/60 px-4 py-3 text-xs text-slate-500">
        <Search className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Filter runbooks by service, tag, or severity scope... (Day-2 coming next)</span>
      </div>

      <EmptyState
        icon={BookOpen}
        title="Runbook Library & Editor — Day 2 Coming Next"
        description="Day 2 unlocks searchable operational runbooks, interactive CLI command checklists, markdown playbooks, and direct incident linking."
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
