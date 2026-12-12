import { useCallback, useEffect, useMemo } from 'react';
import * as Haptics from 'expo-haptics';
import { activeOffers, buildNowPlaying } from '../../selectors/live';
import { describeTarget, findOfficial, selectEmergency, selectMap, selectRoute, selectRouteToPoint } from '../../selectors/map';
import { useFestival } from '../../stores/festival';
import { useClock, useLive } from '../../stores/live';
import { useMapUi } from '../../stores/mapUi';
import { useSession, type MapTarget } from '../../stores/session';
import { pxToGrid } from '../../services/offline/walkRoute';
import { myPoint, usePosition } from '../../stores/position';

/** Shared state and derived data for the Map tab and the full-screen landscape map. */
export function useMapModel() {
  const pack = useFestival((state) => state.pack);
  const live = useLive((state) => state.data);
  const { zoneId, mapTarget, emergency, emergencyKind, offlineForced, networkDown } = useSession();
  const { realNow, festivalNow } = useClock();
  const ui = useMapUi();
  const position = usePosition();
  const startPoint = myPoint(position, realNow);
  const startKey = startPoint ? `${Math.round(startPoint.x)},${Math.round(startPoint.y)}` : '';
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const start = useMemo(() => startPoint && { x: startPoint.x, y: startPoint.y }, [startKey]);

  // Deep links from other tabs (AI cards, Live hero, plan items) land here.
  useEffect(() => {
    if (!mapTarget) return;
    const target = describeTarget(pack, mapTarget);
    if (target) ui.set({ filter: 'All', pin: mapTarget, walkingTo: mapTarget, focus: { x: target.point.x, y: target.point.y } });
    useSession.setState({ mapTarget: null });
  }, [mapTarget, pack]); // eslint-disable-line react-hooks/exhaustive-deps

  const data = useMemo(() => selectMap(pack, live, ui.filter, realNow), [pack, live, ui.filter, Math.floor(realNow / 30_000)]); // eslint-disable-line react-hooks/exhaustive-deps
  const routeFor = useCallback((target: MapTarget | null) => {
    if (!target) return null;
    if (target.kind !== 'official') return selectRoute(pack, zoneId, target, start);
    const item = findOfficial(target.id);
    return item ? selectRouteToPoint(pack, zoneId, pxToGrid(item.px, item.py), item.name, start) : null;
  }, [pack, zoneId, start]);
  const route = useMemo(() => routeFor(ui.walkingTo), [routeFor, ui.walkingTo]);
  const pinRoute = useMemo(() => routeFor(ui.pin), [routeFor, ui.pin]);
  const staffKey = (live.staff ?? []).map((item) => `${item.id}:${item.px}:${item.py}:${item.kind}`).join('|');
  const emergencyVM = useMemo(() => emergency ? selectEmergency(pack, zoneId, live.staff, live.emergency?.active ? 'evacuate' : emergencyKind, start) : null,
    [emergency, emergencyKind, live.emergency?.active, pack, zoneId, staffKey, start]); // eslint-disable-line react-hooks/exhaustive-deps

  const pin = ui.pin;
  const point = pin && describeTarget(pack, pin);
  const vendor = pin?.kind === 'vendor' ? pack.vendors.find((item) => item.id === pin.id) ?? null : null;
  const poi = pin?.kind === 'poi' ? pack.pois.find((item) => item.id === pin.id) ?? null : null;
  const official = pin?.kind === 'official' ? findOfficial(pin.id) ?? null : null;
  const zone = point ? pack.zones.find((item) => item.id === point.zoneId) ?? null : null;
  const queue = vendor ? live.vendors.find((item) => item.vendor_id === vendor.id) ?? null : null;
  const offer = vendor ? activeOffers(live, realNow).find((item) => item.vendor_id === vendor.id) ?? null : null;
  const stage = pin?.kind === 'zone' && zone?.kind === 'stage' ? buildNowPlaying(pack, festivalNow).find((item) => item.stageZoneId === zone.id) ?? null : null;

  const select = useCallback((target: MapTarget) => {
    void Haptics.selectionAsync().catch(() => {});
    ui.set({ pin: target });
  }, [ui]);
  const startRoute = useCallback((target: MapTarget) => ui.set({ walkingTo: target, pin: null }), [ui]);

  return {
    pack, live, data, zoneId, route, pinRoute, emergency: emergencyVM, ui,
    pin, point, vendor, poi, official, zone, queue, offer, stage,
    offline: offlineForced || networkDown, select, startRoute,
    position, start: startPoint,
    here: pack.zones.find((item) => item.id === zoneId) ?? null,
  };
}
