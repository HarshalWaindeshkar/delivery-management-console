import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { userFromToken } from '../middleware/auth.js';

let io = null;

export function initSocket(httpServer) {
  io = new Server(httpServer, { cors: { origin: env.frontendUrls, methods: ['GET', 'POST'] } });

  // Same JWT as the REST API; admins join "admins", riders join their own private room.
  io.use(async (socket, next) => {
    try {
      const user = await userFromToken(socket.handshake.auth?.token);
      socket.data.user = user;
      next();
    } catch (err) {
      next(new Error(err.message));
    }
  });

  io.on('connection', (socket) => {
    const { id, role } = socket.data.user;
    socket.join(role === 'ADMIN' ? 'admins' : `rider:${id}`);
  });
  return io;
}

/** Broadcast an order change to admins and to the rider that owns the order. */
export function emitOrderUpdated(order) {
  if (!io) return;
  io.to('admins').emit('order:updated', order);
  if (order.riderId) io.to(`rider:${order.riderId}`).emit('order:updated', order);
}

export function emitRiderLocations(locations) {
  if (!io || locations.length === 0) return;
  io.to('admins').emit('riders:locations', locations);
  for (const loc of locations) io.to(`rider:${loc.riderId}`).emit('riders:locations', [loc]);
}
