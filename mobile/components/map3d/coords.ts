import type { EmergencyVM, MapRoute, selectMap } from '../../selectors/map';
import type { MapTarget } from '../../stores/session';
import type { Point } from '../../types/api';
import { brandForPlace } from '../../services/foodDirectory';
import { pxToGrid } from '../../services/offline/walkRoute';

export type Map3DData = ReturnType<typeof selectMap>;
export type Map3DRoute = MapRoute | null;

export interface FestivalMap3DProps {
  data: Map3DData;
  zoneId: string;
  highlightStages: boolean;
  route: Map3DRoute;
  onSelect: (target: MapTarget) => void;
  focus: Point | null;
  onFallback: (reason: string) => void;
  /** Emergency mode: exit route in exit green, help staff instead of shops. */
  emergency?: EmergencyVM | null;
  fill?: boolean;
  onFullscreen?: () => void;
  fullscreenIcon?: 'maximize-2' | 'minimize-2';
}

/**
 * Canonical StageFlow grid (0..1000) -> GLB world (metres, Y-up) conversion.
 * Source: MAP.md §4.2 & docs/frontend/MAP_TAB.md §11.
 * Example: Nibiru Arena (517, 669) -> (34.28, h, 101.96).
 */
export const GRID_SCALE = 0.84;
export const GRID_ORIGIN_X = -400;
export const GRID_ORIGIN_Z = -460;

export function gridToWorld(x: number, y: number, h = 0): [number, number, number] {
  return [GRID_SCALE * x + GRID_ORIGIN_X, h, GRID_SCALE * y + GRID_ORIGIN_Z];
}

/** Clamp bounds for the orbit target so the venue never leaves the viewport. */
export const VENUE_TARGET_BOUNDS = {
  minX: -260,
  maxX: 280,
  minZ: -260,
  maxZ: 260,
} as const;

export function clampTargetXZ(x: number, z: number): [number, number] {
  return [
    Math.max(VENUE_TARGET_BOUNDS.minX, Math.min(VENUE_TARGET_BOUNDS.maxX, x)),
    Math.max(VENUE_TARGET_BOUNDS.minZ, Math.min(VENUE_TARGET_BOUNDS.maxZ, z)),
  ];
}

/** Default top-down perspective centred on Central Plaza / main festival grounds. */
export const DEFAULT_CAMERA_TARGET: [number, number, number] = [20, 0, -10];
export const DEFAULT_CAMERA_OFFSET: [number, number, number] = [0, 520, 175];

/**
 * 3D load timing. Mid-range Android phones (e.g. Galaxy S22) need well over 4 s to decode the model, so the
 * map no longer gives up early: after SLOW_LOAD_MS the user can switch to 2D or keep waiting, and only after
 * LOAD_TIMEOUT_MS (or a WebGL/WebView failure) does it fall back to 2D on its own.
 */
export const SLOW_LOAD_MS = 12_000;
export const LOAD_TIMEOUT_MS = 45_000;

/** Serialisable state payload shared by Web engine and Native WebView bridge. */
export interface Map3DOverlayState {
  zoneId: string;
  highlightStages: boolean;
  zones: Array<{
    id: string;
    name: string;
    kind: string;
    wx: number;
    wz: number;
    isStage: boolean;
    isCurrent: boolean;
  }>;
  vendors: Array<{
    id: string;
    name: string;
    wx: number;
    wz: number;
    level: 'short' | 'moderate' | 'surge' | 'unknown';
    minutesLabel: string;
    hasOffer: boolean;
    isOpen: boolean;
  }>;
  pois: Array<{
    id: string;
    name: string;
    category: string;
    wx: number;
    wz: number;
    staff?: boolean;
  }>;
  /** Official NIBIRU places (stands with their brand badge, shops, sports, services), same layer as the 2D map. */
  places: Array<{ id: string; name: string; kind: string; wx: number; wz: number; tint: string; badge: string; brand: boolean }>;
  exits: Array<{ id: string; name: string; wx: number; wz: number }>;
  route: {
    key: string;
    points: Array<[number, number]>;
    /** Hex colour of the route tube (walking blue, or exit green in emergency mode). */
    color: string;
  } | null;
}

/** Thin a dense walkway polyline to points at least ~3 m apart so the tube stays smooth and cheap. */
function thin(points: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 3.5) out.push(p);
  }
  const end = points[points.length - 1];
  if (end && out[out.length - 1] !== end) out.push(end);
  return out;
}

const PLACE_TINT: Record<string, string> = {
  food: '#FF7A3D', coffee: '#A8703F', bar: '#EC4AA4', shop: '#8B5CF6', beauty: '#E470B2', activity: '#22B268', entertainment: '#3F8FE0',
  venue: '#F6C53C', medical: '#EF4646', toilets: '#12B6C9', entrance: '#F2A133', service: '#6B7A90', partner: '#B4669F', police: '#4F8BFF',
  help_desk: '#45D2FF', atm: '#6B7A90', top_up: '#6B7A90', locker: '#6B7A90', tickets: '#F2A133', vip: '#F6C53C', deposit: '#6B7A90',
  sport: '#FF7A1A', lidl: '#0050AA',
};
const PLACE_GLYPH: Record<string, string> = {
  shop: 'S', beauty: '✿', activity: '★', entertainment: '★', venue: '♪', medical: '+', toilets: 'WC', entrance: '→', service: 'i',
  partner: '●', police: 'P', help_desk: 'i', atm: '$', top_up: '₤', locker: 'L', tickets: 'T', vip: 'V', deposit: '♻', sport: '⚽', lidl: 'L',
};

export function buildOverlayState(
  data: Map3DData,
  zoneId: string,
  highlightStages: boolean,
  route: Map3DRoute,
  emergency: EmergencyVM | null = null,
): Map3DOverlayState {
  const exit = emergency?.primary;
  const path = emergency ? exit?.walk?.grid : route?.walk?.grid ?? route?.points;
  const toWorld = (pt: Point): [number, number] => { const [wx, , wz] = gridToWorld(pt.x, pt.y, 0); return [wx, wz]; };
  return {
    zoneId,
    highlightStages,
    zones: data.zones.map((z) => {
      const [wx, , wz] = gridToWorld(z.x, z.y, 0);
      return {
        id: z.id,
        name: z.name,
        kind: z.kind,
        wx,
        wz,
        isStage: z.kind === 'stage',
        isCurrent: z.id === zoneId,
      };
    }),
    vendors: emergency ? [] : data.vendors.map((v) => {
      const [wx, , wz] = gridToWorld(v.x, v.y, 0);
      const mins = v.queue?.estimated_minutes;
      return {
        id: v.id,
        name: v.name,
        wx,
        wz,
        level: v.queue?.level ?? 'unknown',
        minutesLabel: mins == null ? '?' : `${mins}m`,
        hasOffer: v.hasOffer,
        isOpen: v.is_open,
      };
    }),
    pois: emergency
      ? emergency.staff.slice(0, 18).map((item) => {
        const [wx, wz] = toWorld(item.grid);
        return { id: item.id, name: item.name, category: item.kind, wx, wz, staff: true };
      })
      : data.pois.map((p) => {
        const [wx, , wz] = gridToWorld(p.x, p.y, 0);
        return { id: p.id, name: p.name, category: p.category, wx, wz };
      }),
    places: emergency ? [] : data.official.map((item) => {
      const brand = ['food', 'coffee', 'bar'].includes(item.kind) ? brandForPlace(item.id) : null;
      const [wx, wz] = toWorld(pxToGrid(item.px, item.py));
      return { id: item.id, name: brand?.name ?? item.name, kind: item.kind, wx, wz,
        tint: brand?.palette[0] ?? PLACE_TINT[item.kind] ?? '#6B7A90', badge: brand ? brand.badge.slice(0, 3) : PLACE_GLYPH[item.kind] ?? '•', brand: !!brand };
    }),
    exits: emergency ? emergency.exits.map((item) => {
      const [wx, wz] = toWorld(item.point);
      return { id: item.id, name: item.name, wx, wz };
    }) : [],
    route: path && path.length > 1
      ? {
        key: emergency ? `sos:${exit?.id}:${zoneId}` : route?.key ?? path.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join('>'),
        points: thin(path).map(toWorld),
        color: emergency ? '#FF2D3D' : '#2F5BFF',
      }
      : null,
  };
}

/** Resolve a GLB node name (future zone_<id>/vendor_<id>/poi_<id>) or overlay userData into a MapTarget. */
export function resolveTargetFromName(name: string | undefined): MapTarget | null {
  if (!name) return null;
  if (name.startsWith('zone_')) return { kind: 'zone', id: name.slice(5) };
  if (name.startsWith('vendor_')) return { kind: 'vendor', id: name.slice(7) };
  if (name.startsWith('poi_')) return { kind: 'poi', id: name.slice(4) };
  return null;
}
