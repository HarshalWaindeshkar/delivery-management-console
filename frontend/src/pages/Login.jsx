import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Bike, Loader2, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../services/api';

export default function Login() {
  const { user, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (user) return <Navigate to={user.role === 'ADMIN' ? '/admin' : '/rider'} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(errorMessage(err));
      toast.error('Login failed');
    } finally {
      setBusy(false);
    }
  };
  const fill = (em, pw) => { setEmail(em); setPassword(pw); };

  return (
    <div className="grid min-h-full lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-navy-900 p-12 text-white lg:flex">
        <div className="flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-500 text-navy-950"><Bike size={22} strokeWidth={2.4} /></span>
          <span className="text-lg font-extrabold">Delivery Console</span>
        </div>
        <div>
          <h1 className="max-w-md text-4xl font-extrabold leading-tight tracking-tight">Every order, every rider, one live view.</h1>
          <p className="mt-4 max-w-md text-slate-300">Accept orders, let the nearest free rider take them, and watch each delivery move across the city in real time.</p>
        </div>
        <p className="flex items-center gap-2 text-sm text-slate-400"><ShieldCheck size={16} /> All rules are enforced on the server.</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <h2 className="text-2xl font-extrabold text-navy-900">Sign in</h2>
          <p className="mt-1 text-sm text-slate-500">Use your operations or rider account.</p>
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input id="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required autoFocus />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input id="password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
            </div>
            {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
            <button className="btn-primary w-full py-2.5" disabled={busy}>{busy && <Loader2 size={15} className="animate-spin" />} Sign in</button>
          </form>
          <div className="mt-6 rounded-xl border border-dashed border-slate-300 p-4 text-sm">
            <p className="font-semibold text-slate-700">Demo accounts</p>
            <p className="mt-1 text-xs text-slate-500">These public demo credentials are shared. Do not enter personal or sensitive information.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className="btn-secondary btn-sm" onClick={() => fill('admin@beram.com', 'Admin@123')}>Fill admin</button>
              <button type="button" className="btn-secondary btn-sm" onClick={() => fill('rider1@beram.com', 'Rider@123')}>Fill rider</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
