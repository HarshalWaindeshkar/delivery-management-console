const EARTH_RADIUS_KM = 6371.0088;
const toRad = (deg) => (deg * Math.PI) / 180;

/** Great-circle distance between two {latitude, longitude} points, in kilometres (Haversine). */
export function haversineKm(a, b) {
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Move `from` towards `to` by at most `stepMeters`.
 * Over city-scale distances linear interpolation of lat/lng is accurate enough.
 */
export function stepToward(from, to, stepMeters) {
  const distanceM = haversineKm(from, to) * 1000;
  if (distanceM <= stepMeters) return { latitude: to.latitude, longitude: to.longitude, arrived: true };
  const f = stepMeters / distanceM;
  return {
    latitude: from.latitude + (to.latitude - from.latitude) * f,
    longitude: from.longitude + (to.longitude - from.longitude) * f,
    arrived: false,
  };
}
