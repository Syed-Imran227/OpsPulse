import { STATUS_META } from '../utils/formatters';

export function StatusBadge({ status, size = 'sm' }) {
  const meta = STATUS_META[status] || {
    label: status || 'Unknown',
    badgeClass: 'bg-slate-800 text-slate-300 border-slate-700',
    dotClass: 'bg-slate-400',
  };

  const sizeClass =
    size === 'md' ? 'px-2.5 py-1 text-xs gap-1.5' : 'px-2 py-0.5 text-[11px] gap-1.5';

  return (
    <span
      className={`inline-flex items-center rounded-full border font-medium capitalize ${meta.badgeClass} ${sizeClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}
