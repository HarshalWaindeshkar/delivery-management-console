import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import AdminLayout from './layouts/AdminLayout';
import Login from './pages/Login';
import Overview from './pages/Overview';
import Orders from './pages/Orders';
import LiveMap from './pages/LiveMap';
import Riders from './pages/Riders';
import Settings from './pages/Settings';
import RiderDashboard from './pages/RiderDashboard';
import { Skeleton } from './components/ui';

const home = (user) => (user.role === 'ADMIN' ? '/admin' : '/rider');

/** Client-side route guard (UX only – the API enforces roles independently). */
function RequireRole({ role }) {
  const { user, booting } = useAuth();
  if (booting) return <div className="p-8"><Skeleton className="h-10 w-64" /></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role) return <Navigate to={home(user)} replace />;
  return <Outlet />;
}

function Index() {
  const { user, booting } = useAuth();
  if (booting) return null;
  return <Navigate to={user ? home(user) : '/login'} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Index />} />
      <Route path="/login" element={<Login />} />
      <Route element={<RequireRole role="ADMIN" />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Overview />} />
          <Route path="orders" element={<Orders />} />
          <Route path="map" element={<LiveMap />} />
          <Route path="riders" element={<Riders />} />
          <Route path="settings" element={<Settings />} />
        </Route>
      </Route>
      <Route element={<RequireRole role="RIDER" />}>
        <Route path="/rider" element={<RiderDashboard />} />
      </Route>
      <Route path="*" element={<Index />} />
    </Routes>
  );
}
