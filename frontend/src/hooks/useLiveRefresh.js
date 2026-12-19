import { useEffect, useRef } from 'react';
import { useRealtime, useSocketEvent } from '../context/RealtimeContext';

/**
 * Keeps a view fresh: refetch (debounced) whenever the server pushes an order change,
 * and poll as a safety net – every `fallbackMs` while the socket is down, `slowMs` while it is up.
 */
export function useLiveRefresh(reload, { events = ['order:updated'], fallbackMs = 4000, slowMs = 30000 } = {}) {
  const { connected } = useRealtime();
  const timer = useRef(null);
  const trigger = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => reload({ silent: true }), 300);
  };
  useSocketEvent('order:updated', () => events.includes('order:updated') && trigger());
  useSocketEvent('riders:locations', () => events.includes('riders:locations') && trigger());

  useEffect(() => {
    const id = setInterval(() => reload({ silent: true }), connected ? slowMs : fallbackMs);
    return () => clearInterval(id);
  }, [connected, fallbackMs, slowMs, reload]);
  useEffect(() => () => clearTimeout(timer.current), []);
}
