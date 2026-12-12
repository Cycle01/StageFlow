import { localTime, minutesUntil } from '../services/clock';
import { getRouteLocal } from '../services/offline/dijkstra';
import type { Bootstrap, LiveState, Performance } from '../types/api';

const starts = (item: Performance) => Date.parse(item.starts_at);
const ends = (item: Performance) => Date.parse(item.ends_at);
const happening = (item: Performance, now: number) => starts(item) <= now && now < ends(item);
const minutesTo = (pack: Bootstrap, from: string, to: string) =>
  getRouteLocal(pack.zone_edges, from, to)?.walking_minutes ?? null;

export function buildNowPlaying(pack: Bootstrap, festivalNow: number, favorites: string[] = []) {
  const stages = pack.zones.filter((zone) => zone.kind === 'stage').sort((a, b) => a.sort_order - b.sort_order);
  const artist = (performance: Performance) => pack.artists.find((item) => item.id === performance.artist_id);
  return stages.map((zone) => {
    const sets = pack.performances.filter((item) => item.stage_zone_id === zone.id).sort((a, b) => starts(a) - starts(b));
    const current = sets.find((item) => happening(item, festivalNow));
    const next = sets.find((item) => starts(item) > festivalNow);
    return {
      stageZoneId: zone.id,
      stageName: zone.name,
      current: current ? {
        artistName: artist(current)?.name ?? current.artist_id,
        progressPercent: Math.round((festivalNow - starts(current)) / (ends(current) - starts(current)) * 100),
        isFavorite: favorites.includes(current.artist_id),
      } : null,
      next: next ? {
        artistName: artist(next)?.name ?? next.artist_id,
        startsInMinutes: minutesUntil(next.starts_at, festivalNow),
        isFavorite: favorites.includes(next.artist_id),
      } : null,
    };
  });
}

export function buildDepartures(pack: Bootstrap, zoneId: string, festivalNow: number) {
  return pack.transport_routes.map((route) => {
    const walkingMinutes = minutesTo(pack, zoneId, route.pickup_zone_id);
    const departures = pack.transport_departures.filter((item) => item.route_id === route.id && Date.parse(item.departs_at) > festivalNow)
      .sort((a, b) => Date.parse(a.departs_at) - Date.parse(b.departs_at))
      .map((item) => ({
        ...item, time: localTime(item.departs_at),
        catchable: walkingMinutes !== null && Date.parse(item.departs_at) - festivalNow >= walkingMinutes * 60_000,
      }));
    return { ...route, walkingMinutes, departures };
  });
}

export function nearestAid(pack: Bootstrap, zoneId: string) {
  return pack.pois.filter((item) => item.category === 'first_aid')
    .map((item) => ({ ...item, walkingMinutes: minutesTo(pack, zoneId, item.zone_id) }))
    .filter((item) => item.walkingMinutes !== null)
    .sort((a, b) => a.walkingMinutes! - b.walkingMinutes!)[0] ?? null;
}

export function activeOffers(live: LiveState, now: number) {
  return live.offers.filter((offer) => Date.parse(offer.starts_at) <= now && now < Date.parse(offer.ends_at))
    .sort((a, b) => Date.parse(a.ends_at) - Date.parse(b.ends_at));
}

interface LiveInput {
  pack: Bootstrap;
  live: LiveState;
  zoneId: string;
  favorites: string[];
  festivalNow: number;
  realNow: number;
  newsSeenAt: string | null;
}

function selectHero({ pack, zoneId, favorites, festivalNow }: LiveInput) {
  const festivalStart = Date.parse(pack.festival.starts_at);
  if (festivalNow < festivalStart) return { kind: 'before' as const, days: Math.ceil((festivalStart - festivalNow) / 86_400_000) };
  if (!favorites.length) return { kind: 'none' as const };

  const eligible = pack.performances.filter((item) => ends(item) > festivalNow);
  const orderedFavorites = eligible.filter((item) => favorites.includes(item.artist_id)).sort((a, b) =>
    Number(happening(b, festivalNow)) - Number(happening(a, festivalNow))
    || starts(a) - starts(b)
    || favorites.indexOf(a.artist_id) - favorites.indexOf(b.artist_id));
  const performance = orderedFavorites[0]
    ?? eligible.filter((item) => starts(item) > festivalNow).sort((a, b) => starts(a) - starts(b))[0];
  if (!performance) return { kind: 'played' as const };
  const stage = pack.zones.find((item) => item.id === performance.stage_zone_id);
  const walk = minutesTo(pack, zoneId, performance.stage_zone_id);
  return {
    kind: 'performance' as const,
    favorite: orderedFavorites.length > 0,
    artistName: pack.artists.find((item) => item.id === performance.artist_id)?.name ?? performance.artist_id,
    stageId: performance.stage_zone_id,
    stageName: stage?.name ?? 'Festival stage',
    live: happening(performance, festivalNow),
    minutes: Math.max(0, minutesUntil(performance.starts_at, festivalNow)),
    walkingMinutes: walk,
    startsAt: localTime(performance.starts_at),
    endsAt: localTime(performance.ends_at),
  };
}

export function selectLiveTab(input: LiveInput) {
  const { pack, live, zoneId, favorites, festivalNow, realNow, newsSeenAt } = input;
  const offers = activeOffers(live, realNow);
  const offer = offers[0];
  const offerVendor = offer && pack.vendors.find((item) => item.id === offer.vendor_id);
  const queueByVendor = new Map(live.vendors.map((item) => [item.vendor_id, item]));
  const food = pack.vendors.filter((item) => item.is_open && item.category === 'food')
    .flatMap((item) => {
      const minutes = queueByVendor.get(item.id)?.queue_minutes_projected;
      return minutes == null ? [] : [{ ...item, minutes }];
    })
    .sort((a, b) => a.minutes - b.minutes || a.id.localeCompare(b.id))[0] ?? null;
  const transport = buildDepartures(pack, zoneId, festivalNow)
    .flatMap((route) => route.departures.filter((item) => item.catchable).map((item) => ({ ...item, routeName: route.name })))
    .sort((a, b) => Date.parse(a.departs_at) - Date.parse(b.departs_at))[0] ?? null;
  const news = (live.news.length ? live.news : pack.news).slice()
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  return {
    hero: selectHero(input),
    stages: buildNowPlaying(pack, festivalNow, favorites),
    offer: offer && offerVendor ? {
      ...offer,
      endsInMinutes: minutesUntil(offer.ends_at, realNow),
      walkingMinutes: minutesTo(pack, zoneId, offerVendor.zone_id),
      queueMinutes: queueByVendor.get(offer.vendor_id)?.queue_minutes_projected ?? null,
      moreCount: offers.length - 1,
    } : null,
    food,
    transport,
    news: { latest: news[0] ?? null, unread: news.filter((item) => !newsSeenAt || Date.parse(item.created_at) > Date.parse(newsSeenAt)).length },
    emergency: nearestAid(pack, zoneId),
  };
}
