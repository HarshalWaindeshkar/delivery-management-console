import { Ban, Check, Loader2 } from 'lucide-react';
import StatusBadge from './StatusBadge';
import Countdown from './Countdown';
import { canAccept, canCancel, dateTime, money } from '../utils/format';

export function OrderActions({ order, actions, busy, compact }) {
  const sz = compact ? 'btn-sm' : '';
  const accept = canAccept(order);
  const cancel = canCancel(order);
  return (
    <div className="flex items-center gap-1.5">
      <button className={`btn-primary ${sz}`} disabled={!accept || busy} onClick={(e) => { e.stopPropagation(); actions.accept(order); }} title={accept ? 'Accept and auto-assign nearest rider' : 'Only placed orders can be accepted'}>
        {busy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} Accept
      </button>
      <button className={`btn-danger ${sz}`} disabled={!cancel || busy} onClick={(e) => { e.stopPropagation(); actions.cancel(order); }} title={cancel ? 'Cancel order' : 'Only placed or accepted orders can be cancelled'}>
        <Ban size={13} /> Cancel
      </button>
    </div>
  );
}

export default function OrderTable({ orders, onOpen, actions, busyId }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[860px]">
        <thead className="border-b border-slate-200 bg-slate-50/70">
          <tr>
            {['Order', 'Customer', 'Store', 'Rider', 'Amount', 'Status', 'Created', 'Actions'].map((h) => (
              <th key={h} className="th">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {orders.map((o) => (
            <tr key={o.id} className="cursor-pointer transition-colors hover:bg-slate-50/80" onClick={() => onOpen(o.id)}>
              <td className="td font-bold text-navy-900">
                <button className="hover:underline" onClick={(e) => { e.stopPropagation(); onOpen(o.id); }}>#{o.id}</button>
              </td>
              <td className="td">{o.customerName}</td>
              <td className="td text-slate-600">{o.store?.name}</td>
              <td className="td text-slate-600">{o.rider?.name || <span className="text-slate-400">–</span>}</td>
              <td className="td tabular-nums">{money(o.amount)}</td>
              <td className="td">
                <div className="flex flex-col items-start gap-1">
                  <StatusBadge status={o.status} />
                  {o.status === 'placed' && <Countdown createdAt={o.createdAt} />}
                  {o.status === 'accepted' && !o.riderId && <span className="text-xs text-amber-600">waiting for a free rider</span>}
                </div>
              </td>
              <td className="td whitespace-nowrap text-slate-500">{dateTime(o.createdAt)}</td>
              <td className="td">
                {actions ? <OrderActions order={o} actions={actions} busy={busyId === o.id} compact /> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
