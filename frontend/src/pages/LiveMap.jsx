import { Fragment, useEffect, useMemo, useState } from 'react';
import { MapContainer, Marker, Polyline, Popup, TileLayer } from 'react-leaflet';
import { Bike, X } from 'lucide-react';
import { ErrorState, PageHeader, Skeleton } from '../components/ui';
import StatusBadge from '../components/StatusBadge';
import { FitBounds, NAGPUR, TILE_ATTR, TILE_URL, customerIcon, riderIcon, storeIcon } from '../components/MapParts';
import { get } from '../services/api';
import { useFetch } from '../hooks/useFetch';
import { useLiveRefresh } from '../hooks/useLiveRefresh';
import { useSocketEvent } from '../context/RealtimeContext';
import { coord, money, timeOnly } from '../utils/format';

export default function LiveMap() {
  const [riders, setRiders] = useState([]);
  const [selectedId, setSelectedId] = useState(null);

  const { data, loading, error, reload } = useFetch(async () => (await get('/riders/locations')).data);
  useEffect(() => { if (data) setRiders(data); }, [data]);
  // order changes alter busy/available state → refetch; positions arrive through the socket (poll every 2s if it is down)
  useLiveRefresh(reload, { fallbackMs: 2000, slowMs: 20000 });

  // Positions come from the server only – the browser never generates coordinates.
  useSocketEvent('riders:locations', (updates) => {
    const byId = new Map(updates.map((u) => [u.riderId, u]));
    setRiders((prev) => prev.map((r) => (byId.has(r.riderId) ? { ...r, latitude: byId.get(r.riderId).latitude, longitude: byId.get(r.riderId).longitude, updatedAt: byId.get(r.riderId).updatedAt } : r)));
  });

  const selected = riders.find((r) => r.riderId === selectedId);
  const orders = useFetch(async () => (selectedId ? (await get(`/riders/${selectedId}/orders`, { active: true })).data : []), [selectedId]);
  useLiveRefresh(orders.reload, { fallbackMs: 3000, slowMs: 30000 });

  const orderPins = useMemo(() => (selected ? orders.data || [] : []), [selected, orders.data]);
  const fitPoints = useMemo(() => riders.map((r) => [r.latitude, r.longitude]), [riders.length]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <div className="card"><ErrorState message={error} onRetry={reload} /></div>;
  const available = riders.filter((r) => r.available).length;

  return (
    <>
      <PageHeader title="Live map" subtitle={`${riders.length} riders · ${available} available · positions are simulated by the server`} />
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="card overflow-hidden" style={{ height: 'calc(100vh - 210px)', minHeight: 440 }}>
          {loading && !data ? <Skeleton className="h-full w-full" /> : (
            <MapContainer center={NAGPUR} zoom={12} className="h-full w-full">
              <TileLayer url={TILE_URL} attribution={TILE_ATTR} />
              <FitBounds points={fitPoints} />
              {riders.map((r) => (
                <Marker key={r.riderId} position={[r.latitude, r.longitude]} icon={riderIcon({ name: r.name, available: r.available, count: r.activeOrderCount, selected: r.riderId === selectedId })} eventHandlers={{ click: () => setSelectedId(r.riderId) }}>
                  <Popup>
                    <strong>{r.name}</strong><br />
                    {r.available ? 'Available' : 'At capacity'} · {r.activeOrderCount}/2 orders<br />
                    <span className="text-xs text-slate-500">{coord(r.latitude)}, {coord(r.longitude)}</span>
                  </Popup>
                </Marker>
              ))}
              {selected && orderPins.map((o) => (
                <Fragment key={o.id}>
                  <Marker position={[o.store.latitude, o.store.longitude]} icon={storeIcon}><Popup>#{o.id} pickup · {o.store.name}</Popup></Marker>
                  <Marker position={[o.customerLatitude, o.customerLongitude]} icon={customerIcon}><Popup>#{o.id} drop-off · {o.customerName}</Popup></Marker>
                </Fragment>
              ))}
              {selected && orderPins.length > 0 && (() => {
                const cur = orderPins.find((o) => o.status === 'picked_up') || orderPins[orderPins.length - 1];
                const t = cur.status === 'picked_up' ? [cur.customerLatitude, cur.customerLongitude] : [cur.store.latitude, cur.store.longitude];
                return <Polyline positions={[[selected.latitude, selected.longitude], t]} pathOptions={{ color: '#0b1730', dashArray: '6 8', weight: 2 }} />;
              })()}
            </MapContainer>
          )}
        </div>

        <aside className="card flex max-h-[calc(100vh-210px)] min-h-[440px] flex-col overflow-hidden">
          {selected ? (
            <div className="flex-1 overflow-y-auto p-4">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-base font-extrabold text-navy-900">{selected.name}</h2>
                  <p className={`text-sm font-semibold ${selected.available ? 'text-emerald-600' : 'text-orange-600'}`}>{selected.available ? 'Available' : 'At capacity'} · {selected.activeOrderCount}/2 orders</p>
                  <p className="mt-0.5 text-xs text-slate-500">{coord(selected.latitude)}, {coord(selected.longitude)} · updated {timeOnly(selected.updatedAt)}</p>
                </div>
                <button className="rounded-md p-1 text-slate-400 hover:bg-slate-100" onClick={() => setSelectedId(null)} aria-label="Back to rider list"><X size={18} /></button>
              </div>
              <h3 className="mb-2 mt-5 text-xs font-extrabold text-slate-500">Assigned orders</h3>
              {orders.loading && !orders.data ? <Skeleton className="h-20 w-full" /> : (orders.data || []).length === 0 ? <p className="rounded-lg bg-slate-50 p-4 text-center text-sm text-slate-500">No active orders. This rider is free.</p> : (
                <ul className="space-y-2">
                  {orders.data.map((o) => (
                    <li key={o.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                      <div className="flex items-center justify-between"><span className="font-extrabold">#{o.id}</span><StatusBadge status={o.status} /></div>
                      <p className="mt-1 font-semibold text-slate-700">{o.customerName} · {money(o.amount)}</p>
                      <p className="text-xs text-slate-500">From {o.store.name}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <>
              <div className="border-b border-slate-200 p-4">
                <h2 className="text-sm font-extrabold text-navy-900">Riders</h2>
                <div className="mt-2 flex gap-4 text-xs text-slate-500">
                  <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-brand-600" /> Available</span>
                  <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-orange-600" /> At capacity (2/2)</span>
                </div>
                <p className="mt-1 text-xs text-slate-400">Click a rider on the map or in this list.</p>
              </div>
              <ul className="flex-1 divide-y divide-slate-100 overflow-y-auto">
                {riders.map((r) => (
                  <li key={r.riderId}>
                    <button className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50" onClick={() => setSelectedId(r.riderId)}>
                      <span className={`grid h-8 w-8 place-items-center rounded-full text-white ${r.available ? 'bg-brand-600' : 'bg-orange-600'}`}><Bike size={15} /></span>
                      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-800">{r.name}</span><span className="text-xs text-slate-500">{r.activeOrderCount}/2 orders</span></span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
