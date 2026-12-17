import { Activity } from 'lucide-react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function ProtectedRoute({ children }) {
  const { isAuthenticated, initializing } = useAuth();
  const location = useLocation();

  if (initializing) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 text-zinc-600">
        <div className="flex items-center gap-3 rounded-lg border border-zinc-200 bg-white px-5 py-3.5 shadow-xs">
          <Activity className="h-4.5 w-4.5 animate-pulse text-indigo-600" aria-hidden="true" />
          <span className="font-mono text-xs tracking-wide text-zinc-600">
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
