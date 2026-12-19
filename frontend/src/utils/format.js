export const STATUS_META = {
  placed: { label: 'Placed', badge: 'bg-slate-100 text-slate-700 ring-slate-200', dot: 'bg-slate-400', color: '#94a3b8' },
  accepted: { label: 'Accepted', badge: 'bg-sky-50 text-sky-700 ring-sky-200', dot: 'bg-sky-500', color: '#0ea5e9' },
  rider_assigned: { label: 'Rider assigned', badge: 'bg-violet-50 text-violet-700 ring-violet-200', dot: 'bg-violet-500', color: '#8b5cf6' },
  picked_up: { label: 'Picked up', badge: 'bg-amber-50 text-amber-800 ring-amber-200', dot: 'bg-amber-500', color: '#f59e0b' },
  delivered: { label: 'Delivered', badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500', color: '#10b981' },
  cancelled: { label: 'Cancelled', badge: 'bg-rose-50 text-rose-700 ring-rose-200', dot: 'bg-rose-500', color: '#f43f5e' },
};
export const STATUS_ORDER = Object.keys(STATUS_META);

// Mirrors the backend rules so buttons are disabled when the server would refuse. The server still enforces them.
export const canAccept = (o) => o.status === 'placed';
export const canCancel = (o) => o.status === 'placed' || o.status === 'accepted';

export const money = (n) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n ?? 0);
export const dateTime = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '–');
export const timeOnly = (d) => (d ? new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '–');
export const coord = (n) => (typeof n === 'number' ? n.toFixed(5) : '–');
export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase().replace(/[^A-Z]/g, '') || 'R';

export function timeAgo(d) {
  const s = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
