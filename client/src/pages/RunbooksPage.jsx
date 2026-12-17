import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Tag,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { listRunbooks } from '../api/runbooksApi';
import { EmptyState } from '../components/EmptyState';
import { RunbookFormModal } from '../components/RunbookFormModal';
import { SeverityBadge } from '../components/SeverityBadge';
import { formatRelativeTime } from '../utils/formatters';

const SEVERITIES = ['SEV-1', 'SEV-2', 'SEV-3', 'SEV-4'];
const PAGE_LIMIT = 12;

export function RunbooksPage() {
  const navigate = useNavigate();

  const [runbooks, setRunbooks] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 0,
  });

  const [searchInput, setSearchInput] = useState('');
  const [serviceInput, setServiceInput] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [severityScope, setSeverityScope] = useState('');

  const [debouncedFilters, setDebouncedFilters] = useState({
    q: '',
    service: '',
    tag: '',
  });
  const prevTextFiltersRef = useRef({ q: '', service: '', tag: '' });

  const [page, setPage] = useState(1);
  const [reloadTick, setReloadTick] = useState(0);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRunbook, setEditingRunbook] = useState(null);

  // Debounce free-text filter inputs to avoid redundant API requests while typing.
  useEffect(() => {
    const nextQ = searchInput.trim();
    const nextService = serviceInput.trim();
    const nextTag = tagInput.trim();
    const prev = prevTextFiltersRef.current;

    if (prev.q === nextQ && prev.service === nextService && prev.tag === nextTag) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      prevTextFiltersRef.current = { q: nextQ, service: nextService, tag: nextTag };
      setDebouncedFilters({ q: nextQ, service: nextService, tag: nextTag });
      setPage(1);
    }, 250);

    return () => window.clearTimeout(timer);
  }, [searchInput, serviceInput, tagInput]);

  const fetchRunbooks = useCallback(
    async ({ signal, isRefresh = false } = {}) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const data = await listRunbooks(
          {
            q: debouncedFilters.q,
            service: debouncedFilters.service,
            severityScope,
            tag: debouncedFilters.tag,
            page,
            limit: PAGE_LIMIT,
          },
          { signal },
        );

        const items = Array.isArray(data?.items) ? data.items : [];
        const pg = data?.pagination || {};
        setRunbooks(items);
        setPagination({
          page: pg.page ?? page,
          limit: pg.limit ?? PAGE_LIMIT,
          total: pg.total ?? items.length,
          totalPages: pg.totalPages ?? (items.length > 0 ? 1 : 0),
        });
      } catch (err) {
        if (err?.name === 'AbortError') return;
        setError(err?.message || 'Failed to load runbooks from OpsPulse API.');
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [debouncedFilters, severityScope, page],
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchRunbooks({ signal: controller.signal });
    return () => controller.abort();
  }, [fetchRunbooks, reloadTick]);

  const hasActiveFilters = Boolean(
    searchInput.trim() || serviceInput.trim() || tagInput.trim() || severityScope,
  );

  const handleResetFilters = () => {
    setSearchInput('');
    setServiceInput('');
    setTagInput('');
    setSeverityScope('');
    prevTextFiltersRef.current = { q: '', service: '', tag: '' };
    setDebouncedFilters({ q: '', service: '', tag: '' });
    setPage(1);
  };

  const handleSeverityChange = (value) => {
    setSeverityScope(value);
    setPage(1);
  };

  const handleOpenCreate = () => {
    setEditingRunbook(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (runbook) => {
    setEditingRunbook(runbook);
    setModalOpen(true);
  };

  const handleSaved = (_savedRunbook, isEdit) => {
    if (!isEdit) {
      setPage(1);
    }
    setReloadTick((prev) => prev + 1);
  };

  const totalPages = pagination.totalPages || 0;

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
              Runbook Library
            </h1>
            {!loading && !error ? (
              <span className="rounded-md border border-slate-800 bg-slate-900 px-2 py-0.5 font-mono text-xs text-slate-300">
                {pagination.total} {pagination.total === 1 ? 'playbook' : 'playbooks'}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Standardized diagnostic playbooks, copy-ready CLI commands, and severity checklists.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => fetchRunbooks({ isRefresh: true })}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-700 hover:bg-slate-800 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>

          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Runbook</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <section
        aria-label="Filter runbooks"
        className="rounded-xl border border-slate-800/90 bg-slate-900/85 p-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
          {/* Search query */}
          <div className="relative lg:col-span-4">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search title, summary, service, tag..."
              aria-label="Search runbooks"
              className="w-full rounded-lg border border-slate-800 bg-slate-950/90 py-2 pr-3 pl-9 text-xs text-slate-100 placeholder-slate-500 transition-colors focus:border-cyan-500/60 focus:outline-none"
            />
          </div>

          {/* Service filter */}
          <div className="relative lg:col-span-3">
            <Server
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="text"
              value={serviceInput}
              onChange={(e) => setServiceInput(e.target.value)}
              placeholder="Exact service (e.g. session-cache)"
              aria-label="Filter by service"
              className="w-full rounded-lg border border-slate-800 bg-slate-950/90 py-2 pr-3 pl-8 font-mono text-xs text-slate-100 placeholder-slate-500 transition-colors focus:border-cyan-500/60 focus:outline-none"
            />
          </div>

          {/* Severity scope */}
          <div className="lg:col-span-2">
            <select
              value={severityScope}
              onChange={(e) => handleSeverityChange(e.target.value)}
              aria-label="Filter by severity scope"
              className="w-full rounded-lg border border-slate-800 bg-slate-950/90 px-3 py-2 text-xs text-slate-100 transition-colors focus:border-cyan-500/60 focus:outline-none"
            >
              <option value="">All Severities</option>
              {SEVERITIES.map((sev) => (
                <option key={sev} value={sev}>
                  {sev}
                </option>
              ))}
            </select>
          </div>

          {/* Tag filter */}
          <div className="relative lg:col-span-2">
            <Tag
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              placeholder="Exact tag (e.g. redis)"
              aria-label="Filter by tag"
              className="w-full rounded-lg border border-slate-800 bg-slate-950/90 py-2 pr-3 pl-8 font-mono text-xs text-slate-100 placeholder-slate-500 transition-colors focus:border-cyan-500/60 focus:outline-none"
            />
          </div>

          {/* Reset Filters */}
          <div className="flex lg:col-span-1 lg:justify-end">
            <button
              type="button"
              onClick={handleResetFilters}
              disabled={!hasActiveFilters}
              title="Reset Filters"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="lg:sr-only">Reset Filters</span>
            </button>
          </div>
        </div>
      </section>

      {/* Error State */}
      {error ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-rose-400" aria-hidden="true" />
            <div>
              <p className="font-semibold text-rose-100">Unable to load runbook library</p>
              <p className="mt-0.5 text-xs text-rose-200/90">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => fetchRunbooks({ isRefresh: true })}
            className="shrink-0 rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 py-1.5 text-xs font-medium text-rose-100 hover:bg-rose-500/30"
          >
            Retry
          </button>
        </div>
      ) : null}

      {/* Content Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Loading runbooks">
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div
              key={idx}
              className="flex h-56 flex-col justify-between rounded-xl border border-slate-800/80 bg-slate-900/70 p-5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="h-5 w-28 animate-pulse rounded bg-slate-800" />
                  <div className="h-5 w-16 animate-pulse rounded bg-slate-800" />
                </div>
                <div className="h-5 w-4/5 animate-pulse rounded bg-slate-800" />
                <div className="h-12 w-full animate-pulse rounded bg-slate-800/70" />
              </div>
              <div className="flex items-center justify-between border-t border-slate-800/70 pt-3">
                <div className="h-4 w-24 animate-pulse rounded bg-slate-800" />
                <div className="h-4 w-16 animate-pulse rounded bg-slate-800" />
              </div>
            </div>
          ))}
        </div>
      ) : runbooks.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={hasActiveFilters ? 'No runbooks match your filters' : 'No operational runbooks yet'}
          description={
            hasActiveFilters
              ? 'Try clearing your search, service, severity, or tag filters to browse all playbooks.'
              : 'Create your first operational playbook with diagnostic guidance and copyable CLI steps.'
          }
          action={
            hasActiveFilters ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset Filters</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleOpenCreate}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>New Runbook</span>
              </button>
            )
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {runbooks.map((rb) => {
              const id = rb._id || rb.id;
              const stepCount = Array.isArray(rb.checklist) ? rb.checklist.length : 0;
              const tags = Array.isArray(rb.tags) ? rb.tags : [];

              return (
                <article
                  key={id || rb.title}
                  onClick={(e) => {
                    if (e.target.closest('a, button')) return;
                    if (id) navigate(`/runbooks/${id}`);
                  }}
                  className="group flex cursor-pointer flex-col justify-between rounded-xl border border-slate-800/90 bg-slate-900/85 p-5 shadow-sm transition-all hover:border-cyan-500/40 hover:bg-slate-900"
                >
                  <div>
                    {/* Top badges + Edit trigger */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <SeverityBadge severity={rb.severityScope} />
                        <span className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-950 px-2 py-0.5 font-mono text-[11px] font-medium text-cyan-300">
                          <Server className="h-3 w-3 text-slate-400" aria-hidden="true" />
                          <span>{rb.service}</span>
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenEdit(rb);
                        }}
                        aria-label={`Edit ${rb.title}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/90 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-slate-700 hover:bg-slate-800 hover:text-white"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                    </div>

                    {/* Title & Summary */}
                    <h2 className="mt-3.5 text-base font-semibold leading-snug text-white">
                      <Link
                        to={`/runbooks/${id}`}
                        className="transition-colors group-hover:text-cyan-300 focus:outline-none"
                      >
                        {rb.title}
                      </Link>
                    </h2>

                    <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-slate-400">
                      {rb.summary}
                    </p>

                    {/* Tags */}
                    {tags.length > 0 ? (
                      <div className="mt-3.5 flex flex-wrap gap-1.5">
                        {tags.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setTagInput(tag);
                            }}
                            title={`Filter by tag "${tag}"`}
                            className="rounded border border-slate-800 bg-slate-950/80 px-2 py-0.5 font-mono text-[11px] text-slate-300 transition-colors hover:border-cyan-500/40 hover:text-cyan-300"
                          >
                            #{tag}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>

                  {/* Card Footer */}
                  <div className="mt-5 flex items-center justify-between border-t border-slate-800/80 pt-3.5 text-xs">
                    <div className="flex items-center gap-3 text-slate-400">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-300">
                        <ListChecks className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                        <span>
                          {stepCount} {stepCount === 1 ? 'step' : 'steps'}
                        </span>
                      </span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        Updated {formatRelativeTime(rb.updatedAt || rb.createdAt)}
                      </span>
                    </div>

                    <Link
                      to={`/runbooks/${id}`}
                      className="inline-flex items-center gap-1 font-medium text-cyan-400 transition-colors hover:text-cyan-300"
                    >
                      <span>Open</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 ? (
            <nav
              aria-label="Runbook pagination"
              className="flex flex-col items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-slate-900/85 px-4 py-3 sm:flex-row"
            >
              <p className="font-mono text-xs text-slate-400">
                Page <span className="font-semibold text-slate-200">{pagination.page}</span> of{' '}
                <span className="font-semibold text-slate-200">{totalPages}</span> ·{' '}
                <span>{pagination.total} total</span>
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={pagination.page <= 1 || loading}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-700 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={pagination.page >= totalPages || loading}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-700 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </nav>
          ) : null}
        </>
      )}

      <RunbookFormModal
        open={modalOpen}
        runbook={editingRunbook}
        onClose={() => {
          setModalOpen(false);
          setEditingRunbook(null);
        }}
        onSaved={handleSaved}
      />
    </div>
  );
}

export default RunbooksPage;
