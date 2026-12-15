import { ArrowLeft, Compass } from 'lucide-react';
import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-4 text-center text-slate-100">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-cyan-400">
        <Compass className="h-6 w-6" aria-hidden="true" />
      </div>
      <p className="font-mono text-xs uppercase tracking-widest text-cyan-400">404 · Route Not Found</p>
      <h1 className="mt-2 text-2xl font-bold text-white">Telemetry endpoint unavailable</h1>
      <p className="mt-2 max-w-md text-sm text-slate-400">
        The console route you requested does not exist. Return to the Command Center to monitor active incidents.
      </p>
      <Link
        to="/dashboard"
        className="mt-6 inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Return to Dashboard</span>
      </Link>
    </div>
  );
}
