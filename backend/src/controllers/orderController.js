import * as orders from '../services/orderService.js';
import { AppError } from '../utils/errors.js';

export const list = async (req, res) => {
  const { orders: data, meta } = await orders.listOrders(req.query);
  res.json({ success: true, data, meta });
};
export const board = async (_req, res) => res.json({ success: true, data: await orders.orderBoard() });
export const create = async (req, res) => res.status(201).json({ success: true, data: await orders.createOrder(req.body) });

export const getOne = async (req, res) => {
  const order = await orders.getOrderOrThrow(req.params.id);
  // Riders may only open their own orders.
  if (req.user.role === 'RIDER' && order.riderId !== req.user.id) {
    throw new AppError(403, 'FORBIDDEN', 'This order is not assigned to you');
  }
  res.json({ success: true, data: order });
};

export const accept = async (req, res) => {
  const { order, assignment } = await orders.acceptOrder(req.params.id);
  res.json({ success: true, message: `Order #${order.id} assigned to ${assignment.riderName}`, data: order, assignment });
};

export const cancel = async (req, res) => {
  const order = await orders.cancelOrder(req.params.id, 'admin');
  res.json({ success: true, message: `Order #${order.id} cancelled`, data: order });
};
