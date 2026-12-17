const TONE_MAP = {
  default: {
    iconWrap: 'bg-zinc-100 text-zinc-600 border-zinc-200',
  },
  cyan: {
    iconWrap: 'bg-indigo-50 text-indigo-600 border-indigo-200',
  },
  indigo: {
    iconWrap: 'bg-indigo-50 text-indigo-600 border-indigo-200',
  },
  emerald: {
    iconWrap: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  amber: {
    iconWrap: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  rose: {
    iconWrap: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

export function MetricCard({ label, value, subtext, icon: Icon, tone = 'default', loading = false }) {
  const styles = TONE_MAP[tone] || TONE_MAP.default;

  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 transition-colors hover:border-zinc-300">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">{label}</p>
          {loading ? (
            <div className="mt-2.5 h-8 w-20 animate-pulse rounded-md bg-zinc-200/80" />
          ) : (
            <p className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900 tabular-nums">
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
        <div className="mt-3 h-3.5 w-32 animate-pulse rounded bg-zinc-100" />
      ) : subtext ? (
        <p className="mt-2.5 text-xs text-zinc-500">{subtext}</p>
      ) : null}
    </div>
  );
}
