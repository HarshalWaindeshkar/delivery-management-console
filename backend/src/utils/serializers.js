export const orderInclude = {
  store: true,
  rider: { select: { id: true, name: true, email: true } },
};

const round = (n) => (n == null ? n : Math.round(n * 1e6) / 1e6);

export function toOrderDto(order) {
  return {
    id: order.id,
    customerName: order.customerName,
    storeId: order.storeId,
    riderId: order.riderId,
    customerLatitude: order.customerLatitude,
    customerLongitude: order.customerLongitude,
    amount: Number(order.amount),
    status: order.status,
    cancelReason: order.cancelReason,
    createdAt: order.createdAt,
    acceptedAt: order.acceptedAt,
    assignedAt: order.assignedAt,
    pickedUpAt: order.pickedUpAt,
    deliveredAt: order.deliveredAt,
    cancelledAt: order.cancelledAt,
    store: order.store
      ? { id: order.store.id, name: order.store.name, address: order.store.address, latitude: order.store.latitude, longitude: order.store.longitude }
      : undefined,
    rider: order.rider ? { id: order.rider.id, name: order.rider.name, email: order.rider.email } : null,
  };
}

export const toLocationDto = (loc) =>
  loc ? { latitude: round(loc.latitude), longitude: round(loc.longitude), updatedAt: loc.updatedAt } : null;
