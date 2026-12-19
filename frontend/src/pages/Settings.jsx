import { Card, ErrorState, PageHeader, Skeleton } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { API_ORIGIN, get } from '../services/api';
import { useFetch } from '../hooks/useFetch';

const Row = ({ k, v }) => (
  <div className="flex items-center justify-between gap-4 border-b border-slate-100 py-2.5 text-sm last:border-0">
    <span className="text-slate-500">{k}</span>
    <span className="break-all text-right font-semibold text-slate-800">{v}</span>
  </div>
);

export default function Settings() {
  const { user, logout } = useAuth();
  const { connected } = useRealtime();
  const { data, loading, error, reload } = useFetch(async () => (await get('/dashboard/config')).data);

  return (
    <>
      <PageHeader title="Settings" subtitle="Account and system rules (rules are configured on the server)" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Your account">
          <Row k="Name" v={user?.name} />
          <Row k="Email" v={user?.email} />
          <Row k="Role" v={user?.role} />
          <button className="btn-danger mt-4" onClick={logout}>Log out</button>
        </Card>
        <Card title="System rules">
          {error ? <ErrorState message={error} onRetry={reload} /> : loading ? <Skeleton className="h-40 w-full" /> : (
            <>
              <Row k="Auto-cancel unaccepted orders after" v={`${data.autoCancelSeconds} seconds`} />
              <Row k="Max active orders per rider" v={data.maxActiveOrders} />
              <Row k="Rider movement tick" v={`${data.movementIntervalMs} ms`} />
              <Row k="Simulated rider speed" v={`${data.riderSpeedMps} m/s`} />
              <Row k="Background jobs" v={data.jobsEnabled ? 'Running' : 'Disabled'} />
            </>
          )}
        </Card>
        <Card title="Connection">
          <Row k="API" v={API_ORIGIN} />
          <Row k="Realtime (Socket.IO)" v={connected ? 'Connected' : 'Offline – using polling fallback'} />
        </Card>
      </div>
    </>
  );
}
