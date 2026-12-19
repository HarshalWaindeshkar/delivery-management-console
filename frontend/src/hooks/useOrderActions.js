import { useState } from 'react';
import toast from 'react-hot-toast';
import { api, errorCode, errorMessage } from '../services/api';

/** Accept / cancel with consistent toasts. All rules are enforced by the server; we just report the outcome. */
export function useOrderActions(onDone) {
  const [busyId, setBusyId] = useState(null);

  const run = async (order, fn) => {
    setBusyId(order.id);
    try {
      await fn();
    } finally {
      setBusyId(null);
      onDone?.();
    }
  };

  const accept = (order) =>
    run(order, async () => {
      try {
        const { data } = await api.patch(`/orders/${order.id}/accept`);
        toast.success(data.message);
      } catch (e) {
        if (errorCode(e) === 'NO_RIDER_AVAILABLE') toast(errorMessage(e), { icon: '⏳', duration: 7000 });
        else toast.error(errorMessage(e));
      }
    });

  const cancel = (order) => {
    if (!window.confirm(`Cancel order #${order.id} for ${order.customerName}?`)) return Promise.resolve();
    return run(order, async () => {
      try {
        const { data } = await api.patch(`/orders/${order.id}/cancel`);
        toast.success(data.message);
      } catch (e) {
        toast.error(errorMessage(e));
      }
    });
  };

  return { accept, cancel, busyId };
}
