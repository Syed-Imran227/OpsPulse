export const SEVERITY_META = {
  'SEV-1': {
    label: 'SEV-1',
    title: 'Critical Outage',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    barClass: 'bg-rose-600',
    dotClass: 'bg-rose-600',
  },
  'SEV-2': {
    label: 'SEV-2',
    title: 'Major Degradation',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
    barClass: 'bg-orange-500',
    dotClass: 'bg-orange-500',
  },
  'SEV-3': {
    label: 'SEV-3',
    title: 'Minor Impact',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    barClass: 'bg-amber-500',
    dotClass: 'bg-amber-500',
  },
  'SEV-4': {
    label: 'SEV-4',
    title: 'Low / Advisory',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    barClass: 'bg-slate-500',
    dotClass: 'bg-slate-500',
  },
};

export const STATUS_META = {
  open: {
    label: 'Open',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-600',
  },
  investigating: {
    label: 'Investigating',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  mitigated: {
    label: 'Mitigated',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dotClass: 'bg-indigo-500',
  },
  resolved: {
    label: 'Resolved',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-600',
  },
};

export function formatRelativeTime(dateInput, nowInput = Date.now()) {
  if (!dateInput) return '—';
  const targetMs = new Date(dateInput).getTime();
  if (Number.isNaN(targetMs)) return '—';

  const nowMs = typeof nowInput === 'number' ? nowInput : new Date(nowInput).getTime();
  const diffSeconds = Math.floor((nowMs - targetMs) / 1000);

  if (diffSeconds < 0) return 'just now';
  if (diffSeconds < 60) return 'just now';
  if (diffSeconds < 3600) return `${Math.floor(diffSeconds / 60)}m ago`;
  if (diffSeconds < 86400) return `${Math.floor(diffSeconds / 3600)}h ago`;
  return `${Math.floor(diffSeconds / 86400)}d ago`;
}

export function formatDateTime(dateInput) {
  if (!dateInput) return '—';
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatMttr(minutes) {
  if (minutes == null || Number.isNaN(Number(minutes))) return '—';
  const rounded = Math.round(Number(minutes));
  if (rounded < 60) return `${rounded}m`;
  const hrs = Math.floor(rounded / 60);
  const mins = rounded % 60;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

export function formatPercentage(value, decimals = 1) {
  if (value == null || Number.isNaN(Number(value))) return '—';
  const num = Number(value);
  return `${Number.isInteger(num) ? num : num.toFixed(decimals)}%`;
}
