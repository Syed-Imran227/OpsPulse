import { SEVERITY_META } from '../utils/formatters';

export function SeverityBadge({ severity, size = 'sm', showTitle = false }) {
  const meta = SEVERITY_META[severity] || {
    label: severity || 'SEV-?',
    title: 'Unknown severity',
    badgeClass: 'bg-slate-800 text-slate-300 border-slate-700',
    dotClass: 'bg-slate-400',
  };

  const sizeClass =
    size === 'md' ? 'px-2.5 py-1 text-xs gap-1.5' : 'px-2 py-0.5 text-[11px] gap-1.5';

  return (
    <span
      className={`inline-flex items-center rounded-md border font-mono font-semibold tracking-tight ${meta.badgeClass} ${sizeClass}`}
      title={meta.title}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${meta.dotClass} ${
          severity === 'SEV-1' ? 'animate-pulse' : ''
        }`}
        aria-hidden="true"
      />
      <span>{meta.label}</span>
      {showTitle ? <span className="font-sans font-normal opacity-80">· {meta.title}</span> : null}
    </span>
  );
}
