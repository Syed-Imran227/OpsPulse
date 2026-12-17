import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  X,
} from 'lucide-react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Command Center', icon: LayoutDashboard },
  { to: '/incidents', label: 'Incidents', icon: AlertTriangle },
  { to: '/runbooks', label: 'Runbooks', icon: BookOpen },
];

function getRouteContextLabel(pathname) {
  if (pathname.startsWith('/incidents/')) return 'Incident Detail';
  if (pathname.startsWith('/incidents')) return 'Incident Queue';
  if (pathname.startsWith('/runbooks/')) return 'Runbook Viewer';
  if (pathname.startsWith('/runbooks')) return 'Runbook Library';
  return 'Live Operations Overview';
}

function getInitials(name) {
  if (!name) return 'OP';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const navLinkClasses = ({ isActive }) =>
    `flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'border border-zinc-200/90 bg-white text-zinc-900 shadow-xs'
        : 'border border-transparent text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-900'
    }`;

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Brand header */}
      <div className="flex h-14 items-center justify-between border-b border-zinc-200/80 px-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 text-white">
            <Activity className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div>
            <span className="block text-sm font-semibold leading-tight tracking-tight text-zinc-900">
              OpsPulse
            </span>
            <p className="text-[11px] leading-tight text-zinc-500">Incident &amp; SLA Console</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-200/60 hover:text-zinc-900 md:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-4.5 w-4.5" />
        </button>
      </div>

      {/* Primary navigation */}
      <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Main navigation">
        <p className="px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
          Operations
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={navLinkClasses}
              onClick={() => setMobileMenuOpen(false)}
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={`h-4 w-4 shrink-0 ${isActive ? 'text-indigo-600' : 'text-zinc-500'}`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* SLA Policy summary footer */}
      <div className="border-t border-zinc-200/80 p-3">
        <div className="rounded-lg border border-zinc-200 bg-white/80 p-3 text-zinc-600">
          <div className="flex items-center gap-2 text-xs font-medium text-zinc-800">
            <ShieldCheck className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
            <span>SLA Policy</span>
          </div>
          <p className="mt-1 font-mono text-[11px] text-zinc-500">
            SEV-1: 15m / 2h · SEV-2: 30m / 4h
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-zinc-50 text-zinc-900">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-zinc-200 bg-zinc-100/80 md:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-zinc-950/40 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 border-r border-zinc-200 bg-zinc-100">
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-zinc-200 bg-white/95 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md border border-zinc-200 bg-white p-1.5 text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 md:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>
            <span className="text-sm font-semibold text-zinc-900">
              {getRouteContextLabel(location.pathname)}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {user ? (
              <div className="flex items-center gap-2.5 rounded-full border border-zinc-200 bg-white py-1 pr-3 pl-1.5">
                <div className="flex h-6.5 w-6.5 items-center justify-center rounded-full border border-indigo-200 bg-indigo-50 font-mono text-[11px] font-semibold text-indigo-700">
                  {getInitials(user.name)}
                </div>
                <div className="hidden text-left sm:block">
                  <p className="text-xs font-medium leading-tight text-zinc-900">{user.name}</p>
                  <p className="font-mono text-[10px] uppercase leading-tight text-zinc-500">
                    {user.role || 'engineer'}
                  </p>
                </div>
              </div>
            ) : null}

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-900"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
