import { useEffect } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import { initials } from '../utils/format';

export const NAGPUR = [21.1458, 79.0882];
export const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

// Icons are cached by key: re-creating a divIcon on every render would rebuild the marker DOM and break the glide animation.
const cache = new Map();
const icon = (key, make) => {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
};

export const riderIcon = ({ name, available, count, selected }) =>
  icon(`r:${initials(name)}:${available}:${count}:${selected}`, () =>
    L.divIcon({
      className: 'rider-marker',
      iconSize: [36, 36],
      iconAnchor: [18, 18],
      popupAnchor: [0, -18],
      html: `<div class="rm ${available ? 'rm-ok' : 'rm-busy'} ${selected ? 'rm-sel' : ''}">${initials(name)}<i>${count}</i></div>`,
    })
  );

const svg = (path) => `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
export const storeIcon = icon('store', () =>
  L.divIcon({ className: '', iconSize: [26, 26], iconAnchor: [13, 13], html: `<div class="pin-store">${svg('<path d="M3 9l1-5h16l1 5"/><path d="M4 9v11h16V9"/><path d="M9 20v-6h6v6"/>')}</div>` })
);
export const customerIcon = icon('cust', () =>
  L.divIcon({ className: '', iconSize: [26, 26], iconAnchor: [13, 13], html: `<div class="pin-cust">${svg('<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>')}</div>` })
);

/** Zooms to fit the given [lat, lng] points whenever the *set of points* changes (not on every rider tick). */
export function FitBounds({ points, padding = 40, maxZoom = 15 }) {
  const map = useMap();
  const key = points.map((p) => p.join(',')).join('|');
  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) map.setView(points[0], maxZoom);
    else map.fitBounds(points, { padding: [padding, padding], maxZoom });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

/** Small map for one order: store, customer and (live) rider. */
export function MiniMap({ store, customer, rider, height = 240 }) {
  const points = [store && [store.latitude, store.longitude], customer && [customer.latitude, customer.longitude], rider && [rider.latitude, rider.longitude]].filter(Boolean);
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200" style={{ height }}>
      <MapContainer center={points[0] || NAGPUR} zoom={13} className="h-full w-full" scrollWheelZoom={false}>
        <TileLayer url={TILE_URL} attribution={TILE_ATTR} />
        <FitBounds points={[store && [store.latitude, store.longitude], customer && [customer.latitude, customer.longitude]].filter(Boolean)} />
        {store && (
          <Marker position={[store.latitude, store.longitude]} icon={storeIcon}>
            <Popup>Store: {store.name}</Popup>
          </Marker>
        )}
        {customer && (
          <Marker position={[customer.latitude, customer.longitude]} icon={customerIcon}>
            <Popup>Customer drop-off</Popup>
          </Marker>
        )}
        {rider && (
          <Marker position={[rider.latitude, rider.longitude]} icon={riderIcon({ name: rider.name, available: true, count: rider.count ?? 1, selected: false })}>
            <Popup>{rider.name}</Popup>
          </Marker>
        )}
      </MapContainer>
    </div>
  );
}
