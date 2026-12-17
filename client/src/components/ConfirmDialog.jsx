import { useEffect, useId } from 'react';
import { AlertTriangle, Info, Loader2, X } from 'lucide-react';

const VARIANT_STYLES = {
  danger: {
    Icon: AlertTriangle,
    iconWrapClass: 'border-rose-200 bg-rose-50 text-rose-600',
    confirmClass: 'bg-rose-600 text-white hover:bg-rose-700 focus-visible:ring-rose-500',
  },
  warning: {
    Icon: AlertTriangle,
    iconWrapClass: 'border-amber-200 bg-amber-50 text-amber-700',
    confirmClass: 'bg-amber-600 text-white hover:bg-amber-700 focus-visible:ring-amber-500',
  },
  primary: {
    Icon: Info,
    iconWrapClass: 'border-indigo-200 bg-indigo-50 text-indigo-600',
    confirmClass: 'bg-indigo-600 text-white hover:bg-indigo-700 focus-visible:ring-indigo-500',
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
        className="fixed inset-0 bg-zinc-950/40 backdrop-blur-[1px]"
        onClick={() => {
          if (!loading) onCancel?.();
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3.5">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${style.iconWrapClass}`}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h2 id={titleId} className="text-base font-semibold text-zinc-900">
                {title}
              </h2>
              <button
                type="button"
                disabled={loading}
                onClick={onCancel}
                aria-label="Close dialog"
                className="rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-600 disabled:opacity-50"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {message ? (
              <p id={messageId} className="mt-2 text-sm leading-relaxed text-zinc-600">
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
            className="rounded-md border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60 ${style.confirmClass}`}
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
