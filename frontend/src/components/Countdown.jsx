import { useEffect, useState } from 'react';
import { Timer } from 'lucide-react';
import { useConfig } from '../hooks/useConfig';

/** Display-only countdown to the server's auto-cancel. The backend job does the actual cancelling. */
export default function Countdown({ createdAt }) {
  const { autoCancelSeconds } = useConfig();
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const left = Math.round(autoCancelSeconds - (Date.now() - new Date(createdAt).getTime()) / 1000);
  const urgent = left <= 30;
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold tabular-nums ${urgent ? 'text-rose-600' : 'text-slate-500'}`}>
      <Timer size={12} />
      {left > 0 ? `auto-cancel ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'cancelling…'}
    </span>
  );
}
