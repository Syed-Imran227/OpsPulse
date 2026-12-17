import { useEffect, useId } from 'react';
import { AlertTriangle, Info, Loader2, X } from 'lucide-react';

const VARIANT_STYLES = {
  danger: {
    Icon: AlertTriangle,
    iconWrapClass: 'border-rose-500/35 bg-rose-500/15 text-rose-400',
    confirmClass: 'bg-rose-500 text-white hover:bg-rose-400 focus-visible:ring-rose-400',
  },
  warning: {
    Icon: AlertTriangle,
    iconWrapClass: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
    confirmClass: 'bg-amber-500 text-slate-950 hover:bg-amber-400 focus-visible:ring-amber-400',
  },
  primary: {
    Icon: Info,
    iconWrapClass: 'border-cyan-500/35 bg-cyan-500/15 text-cyan-300',
    confirmClass: 'bg-cyan-500 text-slate-950 hover:bg-cyan-400 focus-visible:ring-cyan-400',
  },
};

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  loading = false,
  onConfirm,
  onCancel,
}) {
  const titleId = useId();
  const messageId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !loading) {
        onCancel?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, loading, onCancel]);

  if (!open) return null;

  const style = VARIANT_STYLES[variant] || VARIANT_STYLES.danger;
  const Icon = style.Icon;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={message ? messageId : undefined}
    >
      <div
        className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs"
        onClick={() => {
          if (!loading) onCancel?.();
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-start gap-3.5">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${style.iconWrapClass}`}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h2 id={titleId} className="text-base font-semibold text-white">
                {title}
              </h2>
              <button
                type="button"
                disabled={loading}
                onClick={onCancel}
                aria-label="Close dialog"
                className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-200 disabled:opacity-50"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {message ? (
              <p id={messageId} className="mt-2 text-sm leading-relaxed text-slate-300">
                {message}
              </p>
            ) : null}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="rounded-lg border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-60 ${style.confirmClass}`}
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default ConfirmDialog;
