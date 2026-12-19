import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { Bike, LayoutDashboard, LogOut, Map, Menu, Package, Radio, Settings, WifiOff, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { initials } from '../utils/format';

const NAV = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/orders', label: 'Orders', icon: Package },
  { to: '/admin/map', label: 'Live Map', icon: Map },
  { to: '/admin/riders', label: 'Riders', icon: Bike },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];

export function ConnectionPill() {
  const { connected } = useRealtime();
  return connected ? (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700"><Radio size={12} /> Live</span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700" title="Realtime socket is offline – refreshing every few seconds instead"><WifiOff size={12} /> Polling</span>
  );
}

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);

  const sidebar = (
    <aside className="flex h-full w-64 flex-col bg-navy-900 text-slate-300">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-500 text-navy-950"><Bike size={20} strokeWidth={2.4} /></span>
        <div className="leading-tight">
          <p className="text-sm font-extrabold text-white">Delivery Console</p>
          <p className="text-xs text-slate-400">Operations</p>
        </div>
      </div>
      <nav className="flex-1 space-y-1 px-3 py-2">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ${isActive ? 'bg-navy-700 text-white' : 'hover:bg-navy-800 hover:text-white'}`
            }
          >
            <Icon size={18} /> {label}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-navy-700 p-3">
        <div className="mb-2 flex items-center gap-3 px-2">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-navy-600 text-xs font-bold text-white">{initials(user?.name)}</span>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-semibold text-white">{user?.name}</p>
            <p className="truncate text-xs text-slate-400">{user?.email}</p>
          </div>
        </div>
        <button onClick={logout} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold hover:bg-navy-800 hover:text-white">
          <LogOut size={18} /> Logout
        </button>
      </div>
    </aside>
  );

  return (
    <div className="flex h-full">
      <div className="hidden lg:block">{sidebar}</div>
      {open && (
        <div className="fixed inset-0 z-[1100] flex lg:hidden">
          <div className="absolute inset-0 bg-navy-950/60" onClick={() => setOpen(false)} />
          <div className="relative h-full">{sidebar}</div>
          <button className="relative m-3 h-9 w-9 rounded-full bg-white/10 text-white" onClick={() => setOpen(false)} aria-label="Close menu"><X className="m-auto" size={18} /></button>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:px-8">
          <button className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
          <span className="hidden text-sm font-semibold text-slate-500 lg:block">Nagpur operations</span>
          <ConnectionPill />
        </header>
        <main className="flex-1 overflow-y-auto p-4 lg:p-8"><Outlet /></main>
      </div>
    </div>
  );
}
