import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { listIncidents } from '../api/incidentsApi';
import { EmptyState } from '../components/EmptyState';
import { IncidentFormModal } from '../components/IncidentFormModal';
import { SeverityBadge } from '../components/SeverityBadge';
import { SlaTimerBadge } from '../components/SlaTimerBadge';
import { StatusBadge } from '../components/StatusBadge';
import { formatRelativeTime } from '../utils/formatters';

const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'active', label: 'Active (Open / Inv / Mit)' },
  { value: 'open', label: 'Open' },
  { value: 'investigating', label: 'Investigating' },
  { value: 'mitigated', label: 'Mitigated' },
  { value: 'resolved', label: 'Resolved' },
];

const SEVERITY_OPTIONS = [
  { value: '', label: 'All Severities' },
  { value: 'SEV-1', label: 'SEV-1' },
  { value: 'SEV-2', label: 'SEV-2' },
  { value: 'SEV-3', label: 'SEV-3' },
  { value: 'SEV-4', label: 'SEV-4' },
];

const SLA_OPTIONS = [
  { value: '', label: 'All SLA States' },
  { value: 'on_track', label: 'On Track' },
  { value: 'at_risk', label: 'At Risk' },
  { value: 'breached', label: 'Breached' },
  { value: 'met', label: 'SLA Met' },
  { value: 'breached_resolved', label: 'Resolved Late' },
];

const SORT_OPTIONS = [
  { value: '-createdAt', label: 'Newest Created' },
  { value: '-updatedAt', label: 'Recently Updated' },
  { value: 'resolveDueAt', label: 'Resolve SLA Due' },
  { value: 'ackDueAt', label: 'Ack SLA Due' },
  { value: 'severity', label: 'Severity (SEV-1 First)' },
];

const DEFAULT_FILTERS = {
  q: '',
  status: '',
  severity: '',
  slaStatus: '',
  service: '',
  sort: '-createdAt',
};

const PAGE_LIMIT = 15;

export function IncidentsPage() {
  const navigate = useNavigate();

  const [query, setQuery] = useState({ page: 1, ...DEFAULT_FILTERS });
  const [searchInput, setSearchInput] = useState('');
  const [serviceInput, setServiceInput] = useState('');

  const [incidents, setIncidents] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_LIMIT, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);

  // Debounce text inputs so typing doesn't issue a request per keystroke.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery((prev) => {
        if (prev.q === searchInput && prev.service === serviceInput) return prev;
        return { ...prev, page: 1, q: searchInput, service: serviceInput };
      });
    }, 200);
    return () => window.clearTimeout(timer);
  }, [searchInput, serviceInput]);

  const loadIncidents = useCallback(
    async ({ isRefresh = false } = {}) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const res = await listIncidents({
          page: query.page,
          limit: PAGE_LIMIT,
          q: query.q.trim() || undefined,
          status: query.status || undefined,
          severity: query.severity || undefined,
          slaStatus: query.slaStatus || undefined,
          service: query.service.trim() || undefined,
          sort: query.sort || '-createdAt',
        });

        const items = res?.items ?? res?.incidents ?? [];
        const pag = res?.pagination || {};
        setIncidents(Array.isArray(items) ? items : []);
        setPagination({
          page: pag.page ?? query.page,
          limit: pag.limit ?? PAGE_LIMIT,
          total: pag.total ?? items.length,
          totalPages: pag.totalPages ?? (Math.ceil((pag.total ?? items.length) / PAGE_LIMIT) || 1),
        });
      } catch (err) {
        setError(err?.message || 'Failed to load incident queue.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [query]
  );

  useEffect(() => {
    loadIncidents();
  }, [loadIncidents]);

  const updateSelectFilter = (key, value) => {
    setQuery((prev) => ({ ...prev, page: 1, [key]: value }));
  };

  const clearFilters = () => {
    setSearchInput('');
    setServiceInput('');
    setQuery({ page: 1, ...DEFAULT_FILTERS });
  };

  const hasActiveFilters = Boolean(
    searchInput.trim() ||
      serviceInput.trim() ||
      query.status ||
      query.severity ||
      query.slaStatus ||
      query.sort !== DEFAULT_FILTERS.sort
  );

  const totalPages = Math.max(1, pagination.totalPages || 1);
  const currentPage = Math.min(pagination.page || query.page, totalPages);

  const controlClass =
    'w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 transition-colors focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 sm:text-2xl">Incident Queue</h1>
          <p className="mt-1 text-sm text-zinc-600">
            Search, filter, declare incidents, and track live SLA countdown posture.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => loadIncidents({ isRefresh: true })}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-indigo-700"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            <span>Declare Incident</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <section
        aria-label="Incident filters"
        className="rounded-lg border border-zinc-200 bg-white p-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-3">
            <label htmlFor="filter-q" className="sr-only">
              Search incidents
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <input
              id="filter-q"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search key, title, description..."
              className={`${controlClass} pl-8`}
            />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="filter-status" className="sr-only">
              Status filter
            </label>
            <select
              id="filter-status"
              value={query.status}
              onChange={(e) => updateSelectFilter('status', e.target.value)}
              className={controlClass}
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value || 'all'} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="filter-severity" className="sr-only">
              Severity filter
            </label>
            <select
              id="filter-severity"
              value={query.severity}
              onChange={(e) => updateSelectFilter('severity', e.target.value)}
              className={controlClass}
            >
              {SEVERITY_OPTIONS.map((opt) => (
                <option key={opt.value || 'all'} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="filter-sla" className="sr-only">
              SLA status filter
            </label>
            <select
              id="filter-sla"
              value={query.slaStatus}
              onChange={(e) => updateSelectFilter('slaStatus', e.target.value)}
              className={controlClass}
            >
              {SLA_OPTIONS.map((opt) => (
                <option key={opt.value || 'all'} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-1">
            <label htmlFor="filter-service" className="sr-only">
              Service filter
            </label>
            <input
              id="filter-service"
              type="text"
              value={serviceInput}
              onChange={(e) => setServiceInput(e.target.value)}
              placeholder="Service"
              title="Exact service name (e.g., checkout-api)"
              className={`${controlClass} font-mono`}
            />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="filter-sort" className="sr-only">
              Sort order
            </label>
            <select
              id="filter-sort"
              value={query.sort}
              onChange={(e) => updateSelectFilter('sort', e.target.value)}
              className={controlClass}
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  Sort: {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-3">
          <p className="font-mono text-[11px] text-zinc-500">
            {loading ? 'Loading queue...' : `${pagination.total} matching incidents`}
          </p>
          <button
            type="button"
            onClick={clearFilters}
            disabled={!hasActiveFilters}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Clear Filters</span>
          </button>
        </div>
      </section>

      {/* API Error Banner */}
      {error ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-rose-600" aria-hidden="true" />
            <div>
              <p className="font-semibold text-rose-900">Unable to load incidents</p>
              <p className="mt-0.5 text-xs text-rose-700">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadIncidents({ isRefresh: true })}
            className="shrink-0 rounded-md border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100/60"
          >
            Retry
          </button>
        </div>
      ) : null}

      {/* Incident Queue Table */}
      <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3, 4, 5].map((row) => (
              <div key={row} className="h-12 animate-pulse rounded-md bg-zinc-100" />
            ))}
          </div>
        ) : incidents.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={ShieldCheck}
              title={hasActiveFilters ? 'No incidents match your filters' : 'No incidents declared'}
              description={
                hasActiveFilters
                  ? 'Adjust or clear active search and SLA filters to inspect other incidents.'
                  : 'All monitored services are healthy. Declare a new incident when a disruption occurs.'
              }
              action={
                hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Clear Filters</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCreateOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-indigo-700"
                  >
                    <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Declare Incident</span>
                  </button>
                )
              }
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    <th className="min-w-[270px] py-3 pl-4 pr-3 font-medium">Incident</th>
                    <th className="px-3 py-3 font-medium">Service</th>
                    <th className="px-3 py-3 font-medium">Severity</th>
                    <th className="px-3 py-3 font-medium">Status</th>
                    <th className="px-3 py-3 font-medium">SLA Target</th>
                    <th className="px-3 py-3 font-medium">Assignee</th>
                    <th className="py-3 pl-3 pr-4 text-right font-medium">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {incidents.map((inc) => {
                    const id = inc._id || inc.id;
                    return (
                      <tr
                        key={id || inc.incidentKey}
                        onClick={() => id && navigate(`/incidents/${id}`)}
                        className="cursor-pointer transition-colors hover:bg-zinc-50/80"
                      >
                        <td className="min-w-[270px] py-3.5 pl-4 pr-3">
                          <Link
                            to={`/incidents/${id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="group flex min-w-0 items-center gap-2.5"
                          >
                            <span className="shrink-0 whitespace-nowrap rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-800 group-hover:border-zinc-300">
                              {inc.incidentKey || 'INC'}
                            </span>
                            <span className="line-clamp-1 font-medium text-zinc-900 group-hover:text-indigo-600">
                              {inc.title}
                            </span>
                          </Link>
                        </td>

                        <td className="px-3 py-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs text-zinc-700">{inc.service}</span>
                            {inc.environment ? (
                              <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-600">
                                {inc.environment}
                              </span>
                            ) : null}
                          </div>
                        </td>

                        <td className="px-3 py-3.5 whitespace-nowrap">
                          <SeverityBadge severity={inc.severity} />
                        </td>

                        <td className="px-3 py-3.5 whitespace-nowrap">
                          <StatusBadge status={inc.status} />
                        </td>

                        <td className="px-3 py-3.5 whitespace-nowrap">
                          <SlaTimerBadge incident={inc} live />
                        </td>

                        <td className="px-3 py-3.5 whitespace-nowrap text-xs text-zinc-700">
                          {inc.assignee?.name ? (
                            <span>{inc.assignee.name}</span>
                          ) : (
                            <span className="text-zinc-400">Unassigned</span>
                          )}
                        </td>

                        <td className="py-3.5 pl-3 pr-4 text-right font-mono text-xs whitespace-nowrap text-zinc-500">
                          {formatRelativeTime(inc.updatedAt || inc.createdAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Bar */}
            <div className="flex flex-col gap-3 border-t border-zinc-200 bg-zinc-50/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="font-mono text-xs text-zinc-500">
                Page {currentPage} of {totalPages} · {pagination.total} total
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1 || loading}
                  onClick={() => setQuery((prev) => ({ ...prev, page: Math.max(1, prev.page - 1) }))}
                  className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages || loading}
                  onClick={() =>
                    setQuery((prev) => ({ ...prev, page: Math.min(totalPages, prev.page + 1) }))
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      <IncidentFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSaved={() => {
          if (query.page !== 1) {
            setQuery((prev) => ({ ...prev, page: 1 }));
          } else {
            loadIncidents({ isRefresh: true });
          }
        }}
      />
    </div>
  );
}
