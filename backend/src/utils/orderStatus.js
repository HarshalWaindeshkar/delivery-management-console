import { AppError } from './errors.js';

export const ORDER_STATUSES = ['placed', 'accepted', 'rider_assigned', 'picked_up', 'delivered', 'cancelled'];
/** A rider's "active" orders – these count towards the 2-order limit. */
export const ACTIVE_STATUSES = ['rider_assigned', 'picked_up'];

/** The one and only definition of the order lifecycle. Everything else derives from this. */
const TRANSITIONS = {
  placed: ['accepted', 'cancelled'],
  accepted: ['rider_assigned', 'cancelled'],
  rider_assigned: ['picked_up'],
  picked_up: ['delivered'],
  delivered: [],
  cancelled: [],
};

export const canTransition = (from, to) => (TRANSITIONS[from] || []).includes(to);

export function assertTransition(from, to) {
  if (canTransition(from, to)) return;
  if (TRANSITIONS[from]?.length === 0) {
    throw new AppError(409, 'ORDER_FINAL', `Order is already ${from} and can no longer be modified`);
  }
  if (to === 'cancelled') {
    throw new AppError(409, 'CANCEL_NOT_ALLOWED', `An order can only be cancelled while it is placed or accepted (currently ${from})`);
  }
  throw new AppError(409, 'INVALID_TRANSITION', `Cannot move an order from ${from} to ${to}`);
}
