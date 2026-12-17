import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Clock,
  RefreshCw,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { getAnalyticsSummary } from '../api/analyticsApi';
import { listIncidents } from '../api/incidentsApi';
import { EmptyState } from '../components/EmptyState';
import { MetricCard } from '../components/MetricCard';
import { SeverityBadge } from '../components/SeverityBadge';
import { SlaTimerBadge } from '../components/SlaTimerBadge';
import { StatusBadge } from '../components/StatusBadge';
import {
  SEVERITY_META,
  formatMttr,
  formatPercentage,
  formatRelativeTime,
} from '../utils/formatters';

const SEVERITIES = ['SEV-1', 'SEV-2', 'SEV-3', 'SEV-4'];
const STATUSES = ['open', 'investigating', 'mitigated', 'resolved'];

function normalizeCountMap(source, keys) {
  const counts = {};
  keys.forEach((k) => {
    counts[k] = 0;
  });

  if (!source) return counts;

  if (Array.isArray(source)) {
    source.forEach((item) => {
      const key = item?.severity ?? item?.status ?? item?._id ?? item?.key;
      if (key && key in counts) {
        counts[key] = Number(item.count ?? item.total ?? 0);
      }
    });
    return counts;
  }

  if (typeof source === 'object') {
    keys.forEach((k) => {
      if (source[k] != null) {
        counts[k] = Number(source[k]);
      }
    });
  }

  return counts;
}

function normalizeTopServices(source) {
  if (!Array.isArray(source)) return [];
  return source.map((entry) => ({
    service: entry?.service ?? entry?._id ?? entry?.name ?? 'unknown-service',
    count: Number(entry?.count ?? entry?.total ?? 0),
    activeCount: entry?.activeCount != null ? Number(entry.activeCount) : null,
  }));
}

export function DashboardPage() {
  const navigate = useNavigate();
  const [summary, setSummary] = useState(null);
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const loadDashboard = useCallback(async ({ isRefresh = false } = {}) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const [summaryRes, incidentsRes] = await Promise.all([
        getAnalyticsSummary(),
        listIncidents({ limit: 6 }),
      ]);

      setSummary(summaryRes || null);
      const items = incidentsRes?.items ?? incidentsRes?.incidents ?? [];
      setIncidents(Array.isArray(items) ? items : []);
    } catch (err) {
      setError(err?.message || 'Failed to load operational telemetry from OpsPulse API.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const totals = summary?.totals || {};
  const activeCount = totals.active ?? 0;
  const totalAll = totals.all ?? 0;
  const resolvedCount = totals.resolved ?? 0;
  const breachedActive = totals.breachedActive ?? 0;
  const atRiskActive = totals.atRiskActive ?? 0;
  const slaDangerCount = breachedActive + atRiskActive;

  const severityCounts = normalizeCountMap(summary?.bySeverity, SEVERITIES);
  const severityTotal = Math.max(
    1,
    Object.values(severityCounts).reduce((acc, val) => acc + val, 0)
  );
  const statusCounts = normalizeCountMap(summary?.byStatus, STATUSES);
  const topServices = normalizeTopServices(summary?.topServices).slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 sm:text-2xl">
            Operations Command Center
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Real-time incident queue, SLA countdown posture, and service reliability telemetry.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => loadDashboard({ isRefresh: true })}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>

          <Link
            to="/runbooks"
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50"
          >
            <BookOpen className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
            <span>Runbooks</span>
          </Link>

          <Link
            to="/incidents"
            className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-indigo-700"
          >
            <span>Incident Queue</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* API Error Banner */}
      {error ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-rose-600" aria-hidden="true" />
            <div>
              <p className="font-semibold text-rose-900">Telemetry feed unavailable</p>
              <p className="mt-0.5 text-xs text-rose-700">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadDashboard({ isRefresh: true })}
            className="shrink-0 rounded-md border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100/60"
          >
            Retry Connection
          </button>
        </div>
      ) : null}

      {/* KPI Metric Cards */}
      <section aria-label="Operational KPIs" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Active Incidents"
          value={loading ? '—' : activeCount}
          subtext={loading ? '' : `${totalAll} total logged · ${resolvedCount} resolved`}
          icon={Activity}
          tone="cyan"
          loading={loading}
        />
        <MetricCard
          label="SLA Breached / At-Risk"
          value={loading ? '—' : slaDangerCount}
          subtext={loading ? '' : `${breachedActive} breached · ${atRiskActive} approaching SLA`}
          icon={AlertTriangle}
          tone={breachedActive > 0 ? 'rose' : atRiskActive > 0 ? 'amber' : 'emerald'}
          loading={loading}
        />
        <MetricCard
          label="SLA Compliance"
          value={loading ? '—' : formatPercentage(summary?.slaComplianceRate)}
          subtext="Incidents resolved inside target window"
          icon={ShieldCheck}
          tone="emerald"
          loading={loading}
        />
        <MetricCard
          label="Avg MTTR"
          value={loading ? '—' : formatMttr(summary?.avgMttrMinutes)}
          subtext="Mean time to resolution across resolved"
          icon={Clock}
          tone="default"
          loading={loading}
        />
      </section>

      {/* Analytics Middle Row */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Severity Distribution */}
        <div className="rounded-lg border border-zinc-200 bg-white p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">Severity Distribution</h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                Breakdown across SEV-1 critical through SEV-4 advisory
              </p>
            </div>
            <span className="font-mono text-xs text-zinc-500">
              {loading ? '...' : `${totalAll} incidents`}
            </span>
          </div>

          <div className="mt-5 space-y-3.5">
            {SEVERITIES.map((sev) => {
              const meta = SEVERITY_META[sev];
              const count = severityCounts[sev] ?? 0;
              const pct = totalAll > 0 ? Math.round((count / severityTotal) * 100) : 0;

              return (
                <div key={sev} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <SeverityBadge severity={sev} />
                      <span className="text-zinc-600">{meta.title}</span>
                    </div>
                    <span className="font-mono font-medium text-zinc-800 tabular-nums">
                      {loading ? '—' : `${count} (${pct}%)`}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${meta.barClass}`}
                      style={{ width: loading ? '0%' : `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Workflow Status & Top Services */}
        <div className="flex flex-col gap-4 lg:col-span-5">
          {/* Status Breakdown */}
          <div className="rounded-lg border border-zinc-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-zinc-900">Lifecycle Pipeline</h2>
            <div className="mt-3.5 grid grid-cols-2 gap-2.5">
              {STATUSES.map((statusKey) => (
                  <div
                    key={statusKey}
                    className="flex items-center justify-between rounded-md border border-zinc-200/80 bg-zinc-50/70 px-3 py-2.5"
                  >
                    <StatusBadge status={statusKey} />
                    <span className="font-mono text-sm font-semibold text-zinc-900 tabular-nums">
                      {loading ? '—' : statusCounts[statusKey] ?? 0}
                    </span>
                  </div>
              ))}
            </div>
          </div>

          {/* Top Affected Services */}
          <div className="flex-1 rounded-lg border border-zinc-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900">Top Affected Services</h2>
              <Server className="h-4 w-4 text-zinc-400" aria-hidden="true" />
            </div>

            {loading ? (
              <div className="mt-4 space-y-2.5">
                <div className="h-7 animate-pulse rounded bg-zinc-100" />
                <div className="h-7 animate-pulse rounded bg-zinc-100" />
                <div className="h-7 animate-pulse rounded bg-zinc-100" />
              </div>
            ) : topServices.length === 0 ? (
              <p className="mt-4 text-xs text-zinc-500">No service incident telemetry recorded yet.</p>
            ) : (
              <ul className="mt-3.5 space-y-2">
                {topServices.map((item) => (
                  <li
                    key={item.service}
                    className="flex items-center justify-between rounded-md border border-zinc-200/80 bg-zinc-50/60 px-3 py-2 text-xs"
                  >
                    <span className="font-mono font-medium text-zinc-800">{item.service}</span>
                    <span className="rounded border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-mono text-[11px] text-zinc-600">
                      {item.count} {item.count === 1 ? 'incident' : 'incidents'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Active Incident Queue Table */}
      <section className="rounded-lg border border-zinc-200 bg-white">
        <div className="flex flex-col gap-2 border-b border-zinc-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">Recent Incident Queue</h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Latest 6 incidents prioritized with live SLA countdowns
            </p>
          </div>
          <Link
            to="/incidents"
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
          >
            <span>Open full incident console</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {loading ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-12 animate-pulse rounded-lg bg-zinc-100" />
            ))}
          </div>
        ) : incidents.length === 0 ? (
          <div className="p-5">
            <EmptyState
              compact
              icon={ShieldCheck}
              title="No incidents in queue"
              description="All monitored services are clear, or start the backend seed script to populate sample telemetry."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  <th className="px-5 py-3 font-medium">Incident</th>
                  <th className="px-4 py-3 font-medium">Service</th>
                  <th className="px-4 py-3 font-medium">Severity</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">SLA Target</th>
                  <th className="px-5 py-3 text-right font-medium">Updated</th>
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
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="shrink-0 whitespace-nowrap rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-800">
                            {inc.incidentKey || 'INC'}
                          </span>
                          <span className="line-clamp-1 font-medium text-zinc-900">
                            {inc.title}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-zinc-700">{inc.service}</span>
                          {inc.environment ? (
                            <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-600">
                              {inc.environment}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <SeverityBadge severity={inc.severity} />
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <StatusBadge status={inc.status} />
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <SlaTimerBadge incident={inc} />
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs whitespace-nowrap text-zinc-500">
                        {formatRelativeTime(inc.updatedAt || inc.createdAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
