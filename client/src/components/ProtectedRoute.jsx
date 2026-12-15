import { Activity } from 'lucide-react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function ProtectedRoute({ children }) {
  const { isAuthenticated, initializing } = useAuth();
  const location = useLocation();

  if (initializing) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 text-slate-300">
        <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/80 px-5 py-3.5 shadow-lg">
          <Activity className="h-5 w-5 animate-pulse text-cyan-400" aria-hidden="true" />
          <span className="font-mono text-xs tracking-wide text-slate-300">
            Restoring OpsPulse command session...
          </span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return children ?? <Outlet />;
}
