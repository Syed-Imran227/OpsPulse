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
          <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
            Operations Command Center
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Real-time incident queue, SLA countdown posture, and service reliability telemetry.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => loadDashboard({ isRefresh: true })}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-700 hover:bg-slate-800 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>

          <Link
            to="/runbooks"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-700 hover:bg-slate-800"
          >
            <BookOpen className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
            <span>Runbooks</span>
          </Link>

          <Link
            to="/incidents"
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400"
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
          className="flex flex-col gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-rose-400" aria-hidden="true" />
            <div>
              <p className="font-semibold text-rose-100">Telemetry feed unavailable</p>
              <p className="mt-0.5 text-xs text-rose-200/90">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadDashboard({ isRefresh: true })}
            className="shrink-0 rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 py-1.5 text-xs font-medium text-rose-100 hover:bg-rose-500/30"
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
        <div className="rounded-xl border border-slate-800/90 bg-slate-900/85 p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">Severity Distribution</h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Breakdown across SEV-1 critical through SEV-4 advisory
              </p>
            </div>
            <span className="font-mono text-xs text-slate-400">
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
                      <span className="text-slate-400">{meta.title}</span>
                    </div>
                    <span className="font-mono font-medium text-slate-200">
                      {loading ? '—' : `${count} (${pct}%)`}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-950">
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
          <div className="rounded-xl border border-slate-800/90 bg-slate-900/85 p-5">
            <h2 className="text-sm font-semibold text-white">Lifecycle Pipeline</h2>
            <div className="mt-3.5 grid grid-cols-2 gap-2.5">
              {STATUSES.map((statusKey) => (
                  <div
                    key={statusKey}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2.5"
                  >
                    <StatusBadge status={statusKey} />
                    <span className="font-mono text-sm font-semibold text-slate-100">
                      {loading ? '—' : statusCounts[statusKey] ?? 0}
                    </span>
                  </div>
              ))}
            </div>
          </div>

          {/* Top Affected Services */}
          <div className="flex-1 rounded-xl border border-slate-800/90 bg-slate-900/85 p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Top Affected Services</h2>
              <Server className="h-4 w-4 text-slate-500" aria-hidden="true" />
            </div>

            {loading ? (
              <div className="mt-4 space-y-2.5">
                <div className="h-7 animate-pulse rounded bg-slate-800/70" />
                <div className="h-7 animate-pulse rounded bg-slate-800/70" />
                <div className="h-7 animate-pulse rounded bg-slate-800/70" />
              </div>
            ) : topServices.length === 0 ? (
              <p className="mt-4 text-xs text-slate-400">No service incident telemetry recorded yet.</p>
            ) : (
              <ul className="mt-3.5 space-y-2">
                {topServices.map((item) => (
                  <li
                    key={item.service}
                    className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-950/60 px-3 py-2 text-xs"
                  >
                    <span className="font-mono font-medium text-slate-200">{item.service}</span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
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
      <section className="rounded-xl border border-slate-800/90 bg-slate-900/85">
        <div className="flex flex-col gap-2 border-b border-slate-800/80 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">Recent Incident Queue</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Latest 6 incidents prioritized with live SLA countdowns
            </p>
          </div>
          <Link
            to="/incidents"
            className="inline-flex items-center gap-1 text-xs font-medium text-cyan-400 hover:text-cyan-300"
          >
            <span>Open full incident console</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {loading ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-12 animate-pulse rounded-lg bg-slate-800/60" />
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
                <tr className="border-b border-slate-800/80 bg-slate-950/60 font-mono text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="px-5 py-3 font-medium">Incident</th>
                  <th className="px-4 py-3 font-medium">Service</th>
                  <th className="px-4 py-3 font-medium">Severity</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">SLA Target</th>
                  <th className="px-5 py-3 text-right font-medium">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {incidents.map((inc) => {
                  const id = inc._id || inc.id;
                  return (
                    <tr
                      key={id || inc.incidentKey}
                      onClick={() => id && navigate(`/incidents/${id}`)}
                      className="cursor-pointer transition-colors hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-cyan-300">
                            {inc.incidentKey || 'INC'}
                          </span>
                          <span className="line-clamp-1 font-medium text-slate-100">
                            {inc.title}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-slate-200">{inc.service}</span>
                          {inc.environment ? (
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-400">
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
                      <td className="px-5 py-3.5 text-right font-mono text-xs whitespace-nowrap text-slate-400">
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
