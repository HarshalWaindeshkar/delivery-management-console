import { useNavigate } from 'react-router-dom';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Ban, Bike, CheckCircle2, ClipboardList, Clock, Map, PackagePlus, Percent, Timer, Truck, Users } from 'lucide-react';
import { useState } from 'react';
import { Card, EmptyState, ErrorState, PageHeader, Skeleton, StatCard } from '../components/ui';
import OrderTable from '../components/OrderTable';
import OrderDetailDrawer from '../components/OrderDetailDrawer';
import CreateOrderModal from '../components/CreateOrderModal';
import { get } from '../services/api';
import { useFetch } from '../hooks/useFetch';
import { useLiveRefresh } from '../hooks/useLiveRefresh';
import { useOrderActions } from '../hooks/useOrderActions';
import { STATUS_META, STATUS_ORDER } from '../utils/format';

const dayLabel = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });

export default function Overview() {
  const nav = useNavigate();
  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);
  const { data, loading, error, reload } = useFetch(async () => {
    const [s, a] = await Promise.all([get('/dashboard/stats'), get('/dashboard/analytics')]);
    return { stats: s.data, analytics: a.data };
  });
  useLiveRefresh(reload, { fallbackMs: 4000, slowMs: 20000 });
  const actions = useOrderActions(() => reload({ silent: true }));

  if (error) return <ErrorState message={error} onRetry={reload} />;
  const s = data?.stats;
  const a = data?.analytics;
  const L = loading && !data;

  const pie = s ? STATUS_ORDER.map((k) => ({ name: STATUS_META[k].label, key: k, value: s.byStatus[k] })).filter((d) => d.value > 0) : [];

  return (
    <>
      <PageHeader
        title="Overview"
        subtitle="Live snapshot of orders and riders"
        actions={
          <>
            <button className="btn-secondary" onClick={() => nav('/admin/map')}><Map size={15} /> Live map</button>
            <button className="btn-primary" onClick={() => setCreating(true)}><PackagePlus size={15} /> New order</button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        <StatCard loading={L} label="Total orders" value={s?.totalOrders} icon={ClipboardList} tone="slate" />
        <StatCard loading={L} label="Placed" value={s?.placedOrders} icon={Clock} tone="sky" hint="awaiting acceptance" />
        <StatCard loading={L} label="Active deliveries" value={s?.activeDeliveries} icon={Truck} tone="amber" />
        <StatCard loading={L} label="Delivered" value={s?.deliveredOrders} icon={CheckCircle2} tone="emerald" />
        <StatCard loading={L} label="Cancelled" value={s?.cancelledOrders} icon={Ban} tone="rose" />
        <StatCard loading={L} label="Total riders" value={s?.totalRiders} icon={Users} tone="violet" />
        <StatCard loading={L} label="Available riders" value={s?.availableRiders} icon={Bike} tone="teal" hint={s && `${s.busyRiders} at capacity`} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="Order status distribution">
          {L ? <Skeleton className="h-56 w-full" /> : (
            <div className="flex items-center gap-2">
              <div className="h-56 w-1/2">
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={pie} dataKey="value" nameKey="name" innerRadius={48} outerRadius={80} paddingAngle={2} strokeWidth={0}>
                      {pie.map((d) => <Cell key={d.key} fill={STATUS_META[d.key].color} />)}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="w-1/2 space-y-1.5 text-sm">
                {STATUS_ORDER.map((k) => (
                  <li key={k} className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-600"><span className={`h-2 w-2 rounded-full ${STATUS_META[k].dot}`} />{STATUS_META[k].label}</span>
                    <span className="font-bold tabular-nums">{s.byStatus[k]}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        <Card title="Delivery activity (last 7 days)">
          {L ? <Skeleton className="h-56 w-full" /> : s.deliveryActivity.length === 0 ? <EmptyState title="No activity yet" /> : (
            <div className="h-56">
              <ResponsiveContainer>
                <AreaChart data={s.deliveryActivity.map((d) => ({ ...d, label: dayLabel(d.day) }))} margin={{ left: -20, right: 8, top: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip />
                  <Area type="monotone" dataKey="orders" name="Orders" stroke="#0d9488" fill="#0d948820" strokeWidth={2} />
                  <Area type="monotone" dataKey="delivered" name="Delivered" stroke="#10b981" fill="#10b98120" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card title="Rider availability" action={<button className="text-xs font-semibold text-brand-700 hover:underline" onClick={() => nav('/admin/riders')}>View all</button>}>
          {L ? <Skeleton className="h-56 w-full" /> : (
            <ul className="max-h-56 space-y-2.5 overflow-y-auto pr-1">
              {s.riders.map((r) => (
                <li key={r.id} className="flex items-center gap-3 text-sm">
                  <span className={`h-2 w-2 rounded-full ${r.available ? 'bg-emerald-500' : 'bg-orange-500'}`} />
                  <span className="min-w-0 flex-1 truncate font-semibold text-slate-700">{r.name}</span>
                  <span className="flex gap-1" title={`${r.activeOrderCount} of 2 active orders`}>
                    {[0, 1].map((i) => <span key={i} className={`h-2 w-5 rounded-full ${i < r.activeOrderCount ? 'bg-orange-500' : 'bg-slate-200'}`} />)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="grid grid-cols-3 gap-3 lg:grid-cols-1">
          <StatCard loading={L} label="Avg. delivery time" value={a && `${a.avgDeliveryMinutes} min`} icon={Timer} tone="teal" hint={a && `${a.avgTransitMinutes} min on the road`} />
          <StatCard loading={L} label="Cancellation rate" value={a && `${a.cancelRate}%`} icon={Percent} tone="rose" hint={a && `${a.autoCancelledOrders} auto-cancelled`} />
          <StatCard loading={L} label="Orders per rider" value={a && (a.ordersPerRider.length ? (a.ordersPerRider.reduce((t, r) => t + r.delivered + r.active, 0) / a.ordersPerRider.length).toFixed(1) : 0)} icon={Bike} tone="violet" hint="average, delivered + active" />
        </div>
        <Card title="Orders per rider" className="lg:col-span-2">
          {L ? <Skeleton className="h-52 w-full" /> : (
            <div className="h-52">
              <ResponsiveContainer>
                <BarChart data={a.ordersPerRider.map((r) => ({ ...r, short: r.name.split(' ')[0] }))} margin={{ left: -20, right: 8, top: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="short" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="delivered" name="Delivered" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="active" name="Active" stackId="a" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      <Card title="Recent orders" className="mt-4" pad={false} action={<button className="mr-0 text-xs font-semibold text-brand-700 hover:underline" onClick={() => nav('/admin/orders')}>View all orders</button>}>
        <div className="mt-3">
          {L ? <div className="space-y-2 p-4">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-9 w-full" />)}</div>
            : s.recentOrders.length === 0 ? <EmptyState title="No orders yet" text="Create the first order to get started." />
            : <OrderTable orders={s.recentOrders} onOpen={setOpenId} actions={actions} busyId={actions.busyId} />}
        </div>
      </Card>

      <OrderDetailDrawer orderId={openId} onClose={() => setOpenId(null)} actions={actions} busyId={actions.busyId} onChanged={() => reload({ silent: true })} />
      <CreateOrderModal open={creating} onClose={() => setCreating(false)} onCreated={() => reload({ silent: true })} />
    </>
  );
}
