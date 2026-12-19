import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Columns3, PackagePlus, Search, Table2 } from 'lucide-react';
import { EmptyState, ErrorState, PageHeader, Skeleton } from '../components/ui';
import OrderTable, { OrderActions } from '../components/OrderTable';
import OrderDetailDrawer from '../components/OrderDetailDrawer';
import CreateOrderModal from '../components/CreateOrderModal';
import StatusBadge from '../components/StatusBadge';
import Countdown from '../components/Countdown';
import { get } from '../services/api';
import { useFetch } from '../hooks/useFetch';
import { useLiveRefresh } from '../hooks/useLiveRefresh';
import { useOrderActions } from '../hooks/useOrderActions';
import { money, STATUS_META, STATUS_ORDER, timeAgo } from '../utils/format';

const PAGE_SIZE = 15;

function BoardCard({ order, onOpen, actions, busyId }) {
  return (
    <div className="card cursor-pointer p-3 transition-shadow hover:shadow-md" onClick={() => onOpen(order.id)}>
      <div className="flex items-center justify-between">
        <span className="text-sm font-extrabold text-navy-900">#{order.id}</span>
        <span className="text-xs text-slate-400">{timeAgo(order.createdAt)}</span>
      </div>
      <p className="mt-1 truncate text-sm font-semibold text-slate-700">{order.customerName}</p>
      <p className="truncate text-xs text-slate-500">{order.store?.name}</p>
      <div className="mt-2 flex items-center justify-between text-xs">
        <span className="font-semibold tabular-nums">{money(order.amount)}</span>
        <span className="truncate text-slate-500">{order.rider?.name || '—'}</span>
      </div>
      {order.status === 'placed' && <div className="mt-2"><Countdown createdAt={order.createdAt} /></div>}
      {(order.status === 'placed' || order.status === 'accepted') && (
        <div className="mt-3"><OrderActions order={order} actions={actions} busy={busyId === order.id} compact /></div>
      )}
    </div>
  );
}

export default function Orders() {
  const [view, setView] = useState('board');
  const [status, setStatus] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const { data, loading, error, reload } = useFetch(async () => {
    if (view === 'board') return { board: (await get('/orders/board')).data };
    const res = await get('/orders', { status: status || undefined, search: search || undefined, page, limit: PAGE_SIZE });
    return { list: res.data, meta: res.meta };
  }, [view, status, search, page]);
  useLiveRefresh(reload, { fallbackMs: 3000, slowMs: 20000 });
  const actions = useOrderActions(() => reload({ silent: true }));

  const boardFiltered = (col) => (search ? col.orders.filter((o) => `${o.id} ${o.customerName} ${o.store?.name} ${o.rider?.name || ''}`.toLowerCase().includes(search.toLowerCase())) : col.orders);

  return (
    <>
      <PageHeader
        title="Orders"
        subtitle="Accept or cancel orders. Accepted orders are assigned to the nearest free rider automatically."
        actions={<button className="btn-primary" onClick={() => setCreating(true)}><PackagePlus size={15} /> New order</button>}
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" placeholder="Search id, customer, store, rider" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} aria-label="Search orders" />
        </div>
        {view === 'table' && (
          <select className="input w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Filter by status">
            <option value="">All statuses</option>
            {STATUS_ORDER.map((k) => <option key={k} value={k}>{STATUS_META[k].label}</option>)}
          </select>
        )}
        <div className="ml-auto inline-flex rounded-lg border border-slate-300 bg-white p-0.5">
          {[['board', Columns3, 'Board'], ['table', Table2, 'Table']].map(([v, Icon, label]) => (
            <button key={v} onClick={() => setView(v)} className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold ${view === v ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>
      </div>

      {error ? <div className="card"><ErrorState message={error} onRetry={reload} /></div> : view === 'board' ? (
        <div className="flex gap-3 overflow-x-auto pb-3">
          {STATUS_ORDER.map((k) => {
            const col = data?.board?.[k];
            const items = col ? boardFiltered(col) : [];
            return (
              <div key={k} className="w-72 shrink-0 rounded-xl bg-slate-200/50 p-2.5">
                <div className="mb-2 flex items-center justify-between px-1">
                  <StatusBadge status={k} />
                  <span className="text-xs font-bold tabular-nums text-slate-500">{col?.count ?? '–'}</span>
                </div>
                <div className="max-h-[62vh] space-y-2 overflow-y-auto pr-0.5">
                  {loading && !data ? <Skeleton className="h-28 w-full" /> : items.length === 0 ? <p className="py-6 text-center text-xs text-slate-400">No orders</p> :
                    items.map((o) => <BoardCard key={o.id} order={o} onOpen={setOpenId} actions={actions} busyId={actions.busyId} />)}
                  {col && col.count > col.orders.length && !search && <p className="py-1 text-center text-xs text-slate-400">Latest {col.orders.length} of {col.count} · use Table view for all</p>}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card overflow-hidden">
          {loading && !data ? <div className="space-y-2 p-4">{[...Array(8)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
            : data.list.length === 0 ? <EmptyState title="No orders match" text="Try a different search or status filter." />
            : <OrderTable orders={data.list} onOpen={setOpenId} actions={actions} busyId={actions.busyId} />}
          {data?.meta && data.meta.total > 0 && (
            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-500">
              <span>{data.meta.total} orders · page {data.meta.page} of {data.meta.pages}</span>
              <div className="flex gap-2">
                <button className="btn-secondary btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft size={14} /> Prev</button>
                <button className="btn-secondary btn-sm" disabled={page >= data.meta.pages} onClick={() => setPage((p) => p + 1)}>Next <ChevronRight size={14} /></button>
              </div>
            </div>
          )}
        </div>
      )}

      <OrderDetailDrawer orderId={openId} onClose={() => setOpenId(null)} actions={actions} busyId={actions.busyId} onChanged={() => reload({ silent: true })} />
      <CreateOrderModal open={creating} onClose={() => setCreating(false)} onCreated={() => reload({ silent: true })} />
    </>
  );
}
