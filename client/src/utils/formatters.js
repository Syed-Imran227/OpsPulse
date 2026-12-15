export const SEVERITY_META = {
  'SEV-1': {
    label: 'SEV-1',
    title: 'Critical Outage',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    barClass: 'bg-rose-500',
    dotClass: 'bg-rose-400',
  },
  'SEV-2': {
    label: 'SEV-2',
    title: 'Major Degradation',
    badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
    barClass: 'bg-orange-500',
    dotClass: 'bg-orange-400',
  },
  'SEV-3': {
    label: 'SEV-3',
    title: 'Minor Impact',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    barClass: 'bg-amber-400',
    dotClass: 'bg-amber-400',
  },
  'SEV-4': {
    label: 'SEV-4',
    title: 'Low / Advisory',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
    barClass: 'bg-sky-500',
    dotClass: 'bg-sky-400',
  },
};

export const STATUS_META = {
  open: {
    label: 'Open',
    badgeClass: 'bg-rose-500/10 text-rose-300 border-rose-500/30',
    dotClass: 'bg-rose-400',
  },
  investigating: {
    label: 'Investigating',
    badgeClass: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
    dotClass: 'bg-amber-400',
  },
  mitigated: {
    label: 'Mitigated',
    badgeClass: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30',
    dotClass: 'bg-cyan-400',
  },
  resolved: {
    label: 'Resolved',
    badgeClass: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
    dotClass: 'bg-emerald-400',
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
