import { useEffect, useState } from 'react';
import { api } from '../services/api';

let cached = null;
/** Business-rule config (auto-cancel window etc.) from the server – fetched once. */
export function useConfig() {
  const [config, setConfig] = useState(cached);
  useEffect(() => {
    if (cached) return;
    api.get('/dashboard/config').then((r) => { cached = r.data.data; setConfig(cached); }).catch(() => {});
  }, []);
  return config || { autoCancelSeconds: 120, maxActiveOrders: 2 };
}
