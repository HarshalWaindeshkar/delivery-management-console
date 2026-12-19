import { Bike, Check, LogOut, MapPin, PackageCheck, Store, Truck } from 'lucide-react';
import { Card, EmptyState, ErrorState, Skeleton, StatCard } from '../components/ui';
import StatusBadge from '../components/StatusBadge';
import { ConnectionPill } from '../layouts/AdminLayout';
import { MiniMap } from '../components/MapParts';
import { useAuth } from '../context/AuthContext';
import { useSocketEvent } from '../context/RealtimeContext';
import { get } from '../services/api';
import { useFetch } from '../hooks/useFetch';
import { useLiveRefresh } from '../hooks/useLiveRefresh';
import { coord, dateTime, money } from '../utils/format';

const STEPS = [['rider_assigned', 'Heading to store'], ['picked_up', 'On the way to customer'], ['delivered', 'Delivered']];

function Progress({ status }) {
  const idx = STEPS.findIndex(([k]) => k === status);
  return (
    <ol className="flex items-center gap-1">
      {STEPS.map(([k, label], i) => (
        <li key={k} className="flex flex-1 flex-col gap-1.5">
          <span className={`h-1.5 rounded-full ${i <= idx ? 'bg-brand-600' : 'bg-slate-200'}`} />
          <span className={`text-xs ${i === idx ? 'font-bold text-navy-900' : 'text-slate-400'}`}>{label}</span>
        </li>
      ))}
    </ol>
  );
}

export default function RiderDashboard() {
  const { user, logout } = useAuth();
  const profile = useFetch(async () => (await get('/rider/my-profile')).data);
  const orders = useFetch(async () => (await get('/rider/my-orders')).data);
  const reloadAll = () => { profile.reload({ silent: true }); orders.reload({ silent: true }); };
  useLiveRefresh(reloadAll, { fallbackMs: 3000, slowMs: 15000 });
  // my own position streams in over the socket (server-simulated); distance-left refreshes with the next fetch
  useSocketEvent('riders:locations', (list) => {
    const mine = list.find((l) => l.riderId === user?.id);
    if (mine) profile.setData({ ...profile.data, location: { ...profile.data?.location, latitude: mine.latitude, longitude: mine.longitude } });
  });

  const p = profile.data;
  const all = orders.data || [];
  const active = all.filter((o) => ['rider_assigned', 'picked_up'].includes(o.status));
  const history = all.filter((o) => !['rider_assigned', 'picked_up'].includes(o.status));

  return (
    <div className="min-h-full">
      <header className="flex items-center justify-between bg-navy-900 px-4 py-3 text-white sm:px-8">
        <div className="flex items-center gap-2.5"><span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-500 text-navy-950"><Bike size={20} strokeWidth={2.4} /></span><span className="text-sm font-extrabold">Rider app</span></div>
        <div className="flex items-center gap-3"><ConnectionPill /><button onClick={logout} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold text-slate-200 hover:bg-navy-800"><LogOut size={15} /> Logout</button></div>
      </header>

      <main className="mx-auto max-w-4xl space-y-4 p-4 sm:p-8">
        {profile.error ? <div className="card"><ErrorState message={profile.error} onRetry={profile.reload} /></div> : (
          <>
            <div>
              <h1 className="text-xl font-extrabold text-navy-900 sm:text-2xl">Hi, {user?.name}</h1>
              <p className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-500">
                {p ? <><span className={`h-2 w-2 rounded-full ${p.available ? 'bg-emerald-500' : 'bg-orange-500'}`} />{p.available ? 'Available for new orders' : 'At capacity – 2 active orders'}</> : <Skeleton className="h-4 w-40" />}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <StatCard loading={!p} label="Active orders" value={p && `${p.activeOrderCount} / 2`} icon={Truck} tone="amber" />
              <StatCard loading={!p} label="Delivered" value={p?.deliveredCount} icon={PackageCheck} tone="emerald" />
              <StatCard loading={!p} label="All-time orders" value={p?.totalOrders} icon={Check} tone="teal" />
            </div>
          </>
        )}

        <h2 className="pt-2 text-sm font-extrabold text-navy-900">Active deliveries</h2>
        {orders.error ? <div className="card"><ErrorState message={orders.error} onRetry={orders.reload} /></div> : orders.loading && !orders.data ? <Skeleton className="h-48 w-full" /> : active.length === 0 ? (
          <div className="card"><EmptyState icon={Bike} title="No active orders" text="New orders are assigned to you automatically when you are the nearest free rider." /></div>
        ) : active.map((o, i) => (
          <Card key={o.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3"><span className="text-base font-extrabold text-navy-900">Order #{o.id}</span><StatusBadge status={o.status} /></div>
              <span className="text-base font-extrabold tabular-nums">{money(o.amount)}</span>
            </div>
            <div className="mt-4"><Progress status={o.status} /></div>
            {i === 0 && o.progress && <p className="mt-3 text-sm font-semibold text-brand-700">{o.progress.distanceKm} km to the {o.progress.target}</p>}
            {i > 0 && <p className="mt-3 text-sm text-slate-500">Queued – you’ll start this after your first delivery.</p>}
            <div className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
              <div><p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500"><Store size={13} /> Pickup</p><p className="mt-0.5 font-bold">{o.store.name}</p><p className="text-xs text-slate-500">{o.store.address}</p></div>
              <div><p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500"><MapPin size={13} /> Drop-off</p><p className="mt-0.5 font-bold">{o.customerName}</p><p className="text-xs tabular-nums text-slate-500">{coord(o.customerLatitude)}, {coord(o.customerLongitude)}</p></div>
            </div>
            {i === 0 && <div className="mt-4"><MiniMap store={o.store} customer={{ latitude: o.customerLatitude, longitude: o.customerLongitude }} rider={p?.location && { ...p.location, name: user.name, count: p.activeOrderCount }} height={220} /></div>}
          </Card>
        ))}

        <h2 className="pt-2 text-sm font-extrabold text-navy-900">History</h2>
        <div className="card overflow-x-auto">
          {history.length === 0 ? <EmptyState title="Nothing here yet" /> : (
            <table className="w-full min-w-[520px]"><thead className="border-b border-slate-200 bg-slate-50/70"><tr>{['Order', 'Customer', 'Store', 'Amount', 'Status', 'Date'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">{history.slice(0, 20).map((o) => (
                <tr key={o.id}><td className="td font-bold">#{o.id}</td><td className="td">{o.customerName}</td><td className="td text-slate-600">{o.store.name}</td><td className="td tabular-nums">{money(o.amount)}</td><td className="td"><StatusBadge status={o.status} /></td><td className="td whitespace-nowrap text-slate-500">{dateTime(o.deliveredAt || o.cancelledAt || o.createdAt)}</td></tr>
              ))}</tbody></table>
          )}
        </div>
      </main>
    </div>
  );
}
