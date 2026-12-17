import { ArrowLeft, Compass } from 'lucide-react';
import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-4 text-center text-zinc-900">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-zinc-200 bg-white text-indigo-600 shadow-xs">
        <Compass className="h-6 w-6" aria-hidden="true" />
      </div>
      <p className="font-mono text-xs font-medium uppercase tracking-widest text-indigo-600">
        404 · Route Not Found
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900">
        Telemetry endpoint unavailable
      </h1>
      <p className="mt-2 max-w-md text-sm text-zinc-600">
        The console route you requested does not exist. Return to the Command Center to monitor active incidents.
      </p>
      <Link
        to="/dashboard"
        className="mt-6 inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-700"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Return to Dashboard</span>
      </Link>
    </div>
  );
}
