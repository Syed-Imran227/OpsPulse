const TONE_MAP = {
  default: {
    iconWrap: 'bg-slate-800/80 text-slate-300 border-slate-700/70',
    accent: 'text-slate-100',
  },
  cyan: {
    iconWrap: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30',
    accent: 'text-cyan-300',
  },
  emerald: {
    iconWrap: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
    accent: 'text-emerald-300',
  },
  amber: {
    iconWrap: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
    accent: 'text-amber-300',
  },
  rose: {
    iconWrap: 'bg-rose-500/10 text-rose-300 border-rose-500/30',
    accent: 'text-rose-300',
  },
};

export function MetricCard({ label, value, subtext, icon: Icon, tone = 'default', loading = false }) {
  const styles = TONE_MAP[tone] || TONE_MAP.default;

  return (
    <div className="rounded-xl border border-slate-800/90 bg-slate-900/85 p-4 shadow-sm transition-colors hover:border-slate-700/80">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{label}</p>
          {loading ? (
            <div className="mt-2.5 h-8 w-20 animate-pulse rounded-md bg-slate-800" />
          ) : (
            <p className={`mt-2 font-mono text-2xl font-semibold tracking-tight ${styles.accent}`}>
              {value}
            </p>
          )}
        </div>
        {Icon ? (
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${styles.iconWrap}`}>
            <Icon className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
        ) : null}
      </div>
      {loading ? (
        <div className="mt-3 h-3.5 w-32 animate-pulse rounded bg-slate-800/70" />
      ) : subtext ? (
        <p className="mt-2.5 text-xs text-slate-400">{subtext}</p>
      ) : null}
    </div>
  );
}
