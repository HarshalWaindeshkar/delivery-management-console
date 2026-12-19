import { useCallback, useEffect, useState } from 'react';
import { MapPin, Store as StoreIcon, User } from 'lucide-react';
import { ErrorState, Overlay, Skeleton } from './ui';
import StatusBadge from './StatusBadge';
import Countdown from './Countdown';
import { OrderActions } from './OrderTable';
import { MiniMap } from './MapParts';
import { api, errorMessage } from '../services/api';
import { useSocketEvent } from '../context/RealtimeContext';
import { coord, dateTime, money } from '../utils/format';

const STEPS = [
  ['createdAt', 'Order placed'],
  ['acceptedAt', 'Accepted'],
  ['assignedAt', 'Rider assigned'],
  ['pickedUpAt', 'Picked up'],
  ['deliveredAt', 'Delivered'],
  ['cancelledAt', 'Cancelled'],
];

export default function OrderDetailDrawer({ orderId, onClose, actions, busyId, onChanged }) {
  const [order, setOrder] = useState(null);
  const [rider, setRider] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/orders/${orderId}`);
      setOrder(data.data);
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [orderId]);

  useEffect(() => {
    setOrder(null);
    setRider(null);
    if (orderId) load();
  }, [orderId, load]);

  // initial rider position, then live updates over the socket
  useEffect(() => {
    if (!order?.riderId) return setRider(null);
    api.get(`/riders/${order.riderId}`).then((r) => setRider({ name: r.data.data.name, ...r.data.data.location })).catch(() => {});
  }, [order?.riderId]);

  useSocketEvent('order:updated', (o) => {
    if (o.id === orderId) { setOrder(o); onChanged?.(); }
  });
  useSocketEvent('riders:locations', (list) => {
    const mine = list.find((l) => l.riderId === order?.riderId);
    if (mine) setRider((r) => (r ? { ...r, latitude: mine.latitude, longitude: mine.longitude } : r));
  });

  const finished = order && ['delivered', 'cancelled'].includes(order.status);
  return (
    <Overlay open={Boolean(orderId)} onClose={onClose} title={`Order #${orderId}`} variant="drawer">
      {error && <ErrorState message={error} onRetry={load} />}
      {!error && !order && <div className="space-y-3"><Skeleton className="h-8 w-40" /><Skeleton className="h-40 w-full" /><Skeleton className="h-60 w-full" /></div>}
      {order && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <StatusBadge status={order.status} />
              {order.status === 'placed' && <Countdown createdAt={order.createdAt} />}
              {order.cancelReason === 'auto_timeout' && <span className="text-xs text-rose-600">auto-cancelled (not accepted in time)</span>}
            </div>
            {actions && !finished && <OrderActions order={order} actions={actions} busy={busyId === order.id} />}
          </div>

          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div><dt className="flex items-center gap-1 text-xs font-semibold text-slate-500"><User size={12} /> Customer</dt><dd className="mt-0.5 font-semibold">{order.customerName}</dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Amount</dt><dd className="mt-0.5 font-semibold tabular-nums">{money(order.amount)}</dd></div>
            <div><dt className="flex items-center gap-1 text-xs font-semibold text-slate-500"><StoreIcon size={12} /> Store</dt><dd className="mt-0.5 font-semibold">{order.store.name}</dd><dd className="text-xs text-slate-500">{order.store.address}</dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Rider</dt><dd className="mt-0.5 font-semibold">{order.rider?.name || <span className="font-normal text-slate-400">Not assigned</span>}</dd></div>
            <div><dt className="flex items-center gap-1 text-xs font-semibold text-slate-500"><MapPin size={12} /> Store location</dt><dd className="mt-0.5 tabular-nums text-slate-600">{coord(order.store.latitude)}, {coord(order.store.longitude)}</dd></div>
            <div><dt className="flex items-center gap-1 text-xs font-semibold text-slate-500"><MapPin size={12} /> Customer location</dt><dd className="mt-0.5 tabular-nums text-slate-600">{coord(order.customerLatitude)}, {coord(order.customerLongitude)}</dd></div>
          </dl>

          <MiniMap store={order.store} customer={{ latitude: order.customerLatitude, longitude: order.customerLongitude }} rider={!finished ? rider : null} />

          <div>
            <h3 className="mb-2 text-xs font-extrabold text-slate-500">Timeline</h3>
            <ol className="space-y-2">
              {STEPS.filter(([k]) => order[k]).map(([k, label]) => (
                <li key={k} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
                  <span className="font-semibold text-slate-700">{label}</span>
                  <span className="text-slate-500">{dateTime(order[k])}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </Overlay>
  );
}
