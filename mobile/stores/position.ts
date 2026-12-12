// Where the user is on the map.
// 1. GPS when the phone has a fix inside the venue (expo-location, official map georeference).
// 2. Otherwise the spot they pinned by hand (long-press the map), kept on the phone and used offline,
//    for routes and emergency mode, until a real GPS fix arrives.
import * as Location from 'expo-location';
import { create } from 'zustand';
import { gridToPx, pxToGrid } from '../services/offline/walkRoute';
import { readCache, writeCache } from '../services/storage';
import type { Bootstrap, Point } from '../types/api';
import { useSession } from './session';

// map3d/data/img_affine.json: metres east/north of (lat0, lon0) = ax|ay · [px, py, 1] on the 3840×2016 official map.
const AFFINE = {
  lat0: 43.9645, lon0: 28.643, kx: 80124.80385006548, ky: 110574,
  ax: [0.2752043748108084, -0.10801796629483318, -544.6767180456914],
  ay: [-0.08874567657764022, -0.2408134987582375, 498.9883442105661],
};
const IMAGE = { w: 3840, h: 2016 };
const GPS_FRESH_MS = 60_000;
const GPS_MAX_ACCURACY_M = 60;

/** Latitude/longitude → official-map pixels (inverse of the 2×2 affine part). */
export function latLonToPx(lat: number, lon: number) {
  const east = (lon - AFFINE.lon0) * AFFINE.kx - AFFINE.ax[2];
  const north = (lat - AFFINE.lat0) * AFFINE.ky - AFFINE.ay[2];
  const [a, b] = AFFINE.ax, [c, d] = AFFINE.ay;
  const det = a * d - b * c;
  return { x: (d * east - b * north) / det, y: (-c * east + a * north) / det };
}

export interface Fix { x: number; y: number; at: string }
export interface GpsFix extends Fix { accuracy: number }

interface PositionState {
  manual: Fix | null;
  gps: GpsFix | null;
  gpsStatus: 'off' | 'asking' | 'denied' | 'searching' | 'outside' | 'on';
  /** The next tap on the 2D map pins the user's spot. */
  placing: boolean;
  loaded: boolean;
}

export const usePosition = create<PositionState>(() => ({ manual: null, gps: null, gpsStatus: 'off', placing: false, loaded: false }));

export async function loadPosition() {
  if (usePosition.getState().loaded) return;
  const saved = await readCache('offline_pin');
  usePosition.setState({ manual: saved ?? null, loaded: true });
}

function nearestZoneId(pack: Bootstrap, point: Point) {
  return pack.zones.map((zone) => ({ id: zone.id, d: Math.hypot(zone.x - point.x, zone.y - point.y) }))
    .sort((a, b) => a.d - b.d)[0]?.id ?? null;
}

/** Pin the user's spot (image px). Also moves "You are at" to the nearest zone, for walking minutes. */
export function pinMySpot(px: { x: number; y: number }, pack: Bootstrap) {
  const grid = pxToGrid(px.x, px.y);
  const fix: Fix = { x: grid.x, y: grid.y, at: new Date().toISOString() };
  usePosition.setState({ manual: fix, placing: false });
  void writeCache('offline_pin', fix);
  const zone = nearestZoneId(pack, grid);
  if (zone) useSession.getState().chooseZone(zone);
}

export function clearMySpot() {
  usePosition.setState({ manual: null, placing: false });
  void writeCache('offline_pin', null);
}

/** The point routes start from (grid 0..1000) and where it came from, or null for the zone centre. */
export function myPoint(state: PositionState, now = Date.now()): (Point & { source: 'gps' | 'manual' }) | null {
  const gps = state.gps;
  if (gps && now - Date.parse(gps.at) < GPS_FRESH_MS && gps.accuracy <= GPS_MAX_ACCURACY_M) return { x: gps.x, y: gps.y, source: 'gps' };
  if (state.manual) return { x: state.manual.x, y: state.manual.y, source: 'manual' };
  return null;
}

export function myPointPx(state: PositionState) {
  const point = myPoint(state);
  return point ? { ...gridToPx(point.x, point.y), source: point.source } : null;
}

let watcher: Location.LocationSubscription | null = null;

/** Watch GPS while the map is on screen. Works without mobile data; needs a sky view. */
export async function startGps(pack: Bootstrap) {
  if (watcher) return;
  try {
    usePosition.setState({ gpsStatus: 'asking' });
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== 'granted') { usePosition.setState({ gpsStatus: 'denied' }); return; }
    usePosition.setState({ gpsStatus: 'searching' });
    watcher = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, distanceInterval: 5, timeInterval: 5000 },
      (location) => {
        const px = latLonToPx(location.coords.latitude, location.coords.longitude);
        const inside = px.x >= 0 && px.y >= 0 && px.x <= IMAGE.w && px.y <= IMAGE.h;
        if (!inside) { usePosition.setState({ gpsStatus: 'outside', gps: null }); return; }
        const grid = pxToGrid(px.x, px.y);
        const accuracy = location.coords.accuracy ?? 999;
        usePosition.setState({ gps: { x: grid.x, y: grid.y, accuracy, at: new Date(location.timestamp).toISOString() }, gpsStatus: 'on' });
        const zone = nearestZoneId(pack, grid);
        if (zone && accuracy <= GPS_MAX_ACCURACY_M && zone !== useSession.getState().zoneId) useSession.getState().chooseZone(zone);
      },
    );
  } catch {
    usePosition.setState({ gpsStatus: 'off' });
  }
}

export function stopGps() {
  watcher?.remove();
  watcher = null;
  usePosition.setState((state) => ({ gpsStatus: state.gpsStatus === 'denied' ? 'denied' : 'off' }));
}
