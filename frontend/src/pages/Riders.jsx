import { useState } from 'react';
import { Bike, MapPin } from 'lucide-react';
import { EmptyState, ErrorState, Overlay, PageHeader, Skeleton } from '../components/ui';
import StatusBadge from '../components/StatusBadge';
import { get } from '../services/api';
import { useFetch } from '../hooks/useFetch';
import { useLiveRefresh } from '../hooks/useLiveRefresh';
import { coord, dateTime, initials, money } from '../utils/format';

function RiderDrawer({ rider, onClose }) {
  const { data, loading } = useFetch(async () => (rider ? (await get(`/riders/${rider.id}/orders`)).data : []), [rider?.id]);
  return (
    <Overlay open={Boolean(rider)} onClose={onClose} title={rider?.name || ''} variant="drawer">
      {rider && (
        <div className="space-y-5">
          <div className="grid grid-cols-3 gap-3 text-center">
            {[['Active', `${rider.activeOrderCount}/2`], ['Delivered', rider.deliveredCount], ['Status', rider.available ? 'Available' : 'At capacity']].map(([k, v]) => (
              <div key={k} className="rounded-lg bg-slate-50 p-3"><p className="text-xs font-semibold text-slate-500">{k}</p><p className="mt-0.5 text-base font-extrabold text-navy-900">{v}</p></div>
            ))}
          </div>
          <p className="flex items-center gap-1.5 text-sm text-slate-500"><MapPin size={14} /> {rider.location ? `${coord(rider.location.latitude)}, ${coord(rider.location.longitude)}` : 'No location'} · {rider.email}</p>
          <div>
            <h3 className="mb-2 text-xs font-extrabold text-slate-500">Orders (latest 50)</h3>
            {loading ? <Skeleton className="h-32 w-full" /> : data.length === 0 ? <EmptyState title="No orders yet" /> : (
              <ul className="space-y-2">
                {data.map((o) => (
                  <li key={o.id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm">
                    <div><p className="font-semibold">#{o.id} · {o.customerName}</p><p className="text-xs text-slate-500">{o.store.name} · {money(o.amount)} · {dateTime(o.createdAt)}</p></div>
                    <StatusBadge status={o.status} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Overlay>
  );
}

export default function Riders() {
  const [selected, setSelected] = useState(null);
  const { data, loading, error, reload } = useFetch(async () => (await get('/riders')).data);
  useLiveRefresh(reload, { fallbackMs: 4000, slowMs: 20000 });

  if (error) return <div className="card"><ErrorState message={error} onRetry={reload} /></div>;
  return (
    <>
      <PageHeader title="Riders" subtitle="A rider can carry at most 2 active orders at a time" />
      <div className="card overflow-x-auto">
        {loading && !data ? <div className="space-y-2 p-4">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div> : data.length === 0 ? <EmptyState icon={Bike} title="No riders" text="Run the seed script to add riders." /> : (
          <table className="w-full min-w-[720px]">
            <thead className="border-b border-slate-200 bg-slate-50/70"><tr>{['Rider', 'Availability', 'Active orders', 'Delivered', 'Location', 'Current orders'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((r) => (
                <tr key={r.id} className="cursor-pointer hover:bg-slate-50/80" onClick={() => setSelected(r)}>
                  <td className="td"><div className="flex items-center gap-3"><span className="grid h-8 w-8 place-items-center rounded-full bg-navy-800 text-xs font-bold text-white">{initials(r.name)}</span><div><p className="font-bold text-navy-900">{r.name}</p><p className="text-xs text-slate-500">{r.email}</p></div></div></td>
                  <td className="td"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${r.available ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-orange-50 text-orange-700 ring-orange-200'}`}><span className={`h-1.5 w-1.5 rounded-full ${r.available ? 'bg-emerald-500' : 'bg-orange-500'}`} />{r.available ? 'Available' : 'At capacity'}</span></td>
                  <td className="td font-semibold tabular-nums">{r.activeOrderCount} / 2</td>
                  <td className="td tabular-nums">{r.deliveredCount}</td>
                  <td className="td text-xs tabular-nums text-slate-500">{r.location ? `${coord(r.location.latitude)}, ${coord(r.location.longitude)}` : '–'}</td>
                  <td className="td text-xs text-slate-600">{r.activeOrders.length ? r.activeOrders.map((o) => `#${o.id}`).join(', ') : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <RiderDrawer rider={selected} onClose={() => setSelected(null)} />
    </>
  );
}
