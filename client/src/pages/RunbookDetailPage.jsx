import { ArrowLeft, BookOpen, Terminal } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';

export function RunbookDetailPage() {
  const { id } = useParams();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/runbooks"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 hover:text-cyan-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Runbook Library</span>
          </Link>
          <div className="mt-2 flex items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-white">Runbook Playbook</h1>
            <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-xs text-cyan-300">
              {id}
            </span>
          </div>
        </div>

        <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 font-mono text-[11px] font-semibold uppercase text-amber-300">
          Day-2 Viewer
        </span>
      </div>

      <EmptyState
        icon={Terminal}
        title="Runbook Checklist & Markdown Viewer — Day 2 Coming Next"
        description="Day 2 will display step-by-step triage checklists, copyable remediation commands, and linked historical incidents for this runbook."
        action={
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Return to Command Center</span>
          </Link>
        }
      />
    </div>
  );
}
