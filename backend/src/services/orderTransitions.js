import { AppError } from '../utils/errors.js';
import { assertTransition } from '../utils/orderStatus.js';

/**
 * THE single place where an order's status is changed.
 *
 *  1. assertTransition() enforces the lifecycle (no skipping, final states are frozen).
 *  2. The UPDATE is conditional on the status we read ("compare-and-swap"), so if two
 *     requests race (e.g. admin cancel vs. auto-cancel vs. accept) exactly one wins and
 *     the loser gets a 409 instead of silently overwriting the other.
 */
export async function transitionOrder(tx, order, to, extra = {}, guard = {}) {
  assertTransition(order.status, to);
  const { count } = await tx.order.updateMany({
    where: { id: order.id, status: order.status, ...guard },
    data: { status: to, ...extra },
  });
  if (count !== 1) {
    throw new AppError(409, 'STATE_CONFLICT', 'This order was just changed by someone else. Refresh and try again.');
  }
  return { ...order, status: to, ...extra };
}
