import { env } from '../config/env.js';
import { autoCancelStaleOrders, dispatchPendingOrders } from '../services/orderService.js';
import { runMovementTick } from '../services/movementService.js';

const timers = new Set();

/**
 * Self-scheduling loop: the next run is only scheduled after the previous one finished,
 * so slow runs can never overlap (no double-moving riders, no duplicate cancellations).
 */
function loop(name, fn, intervalMs) {
  let stopped = false;
  const run = async () => {
    try {
      await fn();
    } catch (err) {
      console.error(`[job:${name}]`, err.message);
    }
    if (!stopped) {
      const t = setTimeout(run, intervalMs);
      timers.add(t);
    }
  };
  const t = setTimeout(run, intervalMs);
  timers.add(t);
  return () => {
    stopped = true;
  };
}

export function startJobs() {
  if (!env.jobsEnabled) return console.log('[jobs] disabled (JOBS_ENABLED=false)');
  loop('auto-cancel', () => autoCancelStaleOrders(), 2000);
  loop('dispatcher', () => dispatchPendingOrders(), 3000);
  loop('movement', () => runMovementTick(), env.movementIntervalMs);
  console.log(`[jobs] started: auto-cancel after ${env.autoCancelSeconds}s, movement every ${env.movementIntervalMs}ms @ ${env.riderSpeedMps} m/s`);
}

export function stopJobs() {
  for (const t of timers) clearTimeout(t);
  timers.clear();
}
