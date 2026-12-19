import { useEffect } from 'react';
import { AlertTriangle, Inbox, RefreshCw, X } from 'lucide-react';

export const Skeleton = ({ className = '' }) => <div className={`animate-pulse rounded-md bg-slate-200/70 ${className}`} />;

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-extrabold tracking-tight text-navy-900 sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const TONES = {
  slate: 'bg-slate-100 text-slate-600',
  teal: 'bg-brand-50 text-brand-700',
  sky: 'bg-sky-50 text-sky-700',
  amber: 'bg-amber-50 text-amber-700',
  emerald: 'bg-emerald-50 text-emerald-700',
  rose: 'bg-rose-50 text-rose-700',
  violet: 'bg-violet-50 text-violet-700',
};

export function StatCard({ label, value, icon: Icon, tone = 'slate', hint, loading }) {
  return (
    <div className="card flex items-start justify-between p-4">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-slate-500">{label}</p>
        {loading ? <Skeleton className="mt-2 h-7 w-16" /> : <p className="mt-1 text-2xl font-extrabold tabular-nums text-navy-900">{value}</p>}
        {hint && !loading && <p className="mt-0.5 truncate text-xs text-slate-400">{hint}</p>}
      </div>
      {Icon && (
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${TONES[tone]}`}>
          <Icon size={18} />
        </span>
      )}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, text, action }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-400">
        <Icon size={22} />
      </span>
      <p className="mt-3 text-sm font-bold text-slate-700">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-slate-500">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-rose-50 text-rose-500">
        <AlertTriangle size={22} />
      </span>
      <p className="mt-3 text-sm font-bold text-slate-700">Couldn’t load this data</p>
      <p className="mt-1 max-w-sm text-sm text-slate-500">{message}</p>
      {onRetry && (
        <button className="btn-secondary mt-4" onClick={() => onRetry()}>
          <RefreshCw size={14} /> Try again
        </button>
      )}
    </div>
  );
}

/** Centered modal (variant="modal") or right-hand drawer (variant="drawer"). */
export function Overlay({ open, onClose, title, children, variant = 'modal', footer }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  const drawer = variant === 'drawer';
  return (
    <div className="fixed inset-0 z-[1200] flex" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-navy-950/50" onClick={onClose} />
      <div
        className={`relative flex max-h-full flex-col bg-white shadow-xl ${
          drawer ? 'ml-auto h-full w-full max-w-xl' : 'm-auto w-full max-w-lg rounded-2xl'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-extrabold text-navy-900">{title}</h2>
          <button onClick={onClose} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export const Card = ({ title, action, children, className = '', pad = true }) => (
  <section className={`card ${className}`}>
    {(title || action) && (
      <header className="flex items-center justify-between px-4 pt-4">
        <h2 className="text-sm font-extrabold text-navy-900">{title}</h2>
        {action}
      </header>
    )}
    <div className={pad ? 'p-4' : ''}>{children}</div>
  </section>
);
