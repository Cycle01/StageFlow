import type { ZoneEdge } from '../../types/api';

export interface Route {
  walking_minutes: number;
  path_zone_ids: string[];
}

function comparePaths(a: Route, b: Route) {
  const cost = a.walking_minutes - b.walking_minutes || a.path_zone_ids.length - b.path_zone_ids.length;
  if (cost) return cost;
  const first = a.path_zone_ids.join('>');
  const second = b.path_zone_ids.join('>');
  return first === second ? 0 : first < second ? -1 : 1;
}

export function getRouteLocal(edges: ZoneEdge[], from: string, to: string): Route | null {
  const pending = new Map<string, Route>([[from, { walking_minutes: 0, path_zone_ids: [from] }]]);
  const visited = new Set<string>();

  while (pending.size) {
    const [zone, best] = [...pending].sort((a, b) => comparePaths(a[1], b[1]))[0];
    if (zone === to) return best;
    pending.delete(zone);
    visited.add(zone);

    for (const edge of edges) {
      const neighbor = edge.from_zone_id === zone ? edge.to_zone_id
        : edge.to_zone_id === zone ? edge.from_zone_id : null;
      if (!neighbor || visited.has(neighbor)) continue;
      const candidate = {
        walking_minutes: best.walking_minutes + edge.walking_minutes,
        path_zone_ids: [...best.path_zone_ids, neighbor],
      };
      const existing = pending.get(neighbor);
      if (!existing || comparePaths(candidate, existing) < 0) pending.set(neighbor, candidate);
    }
  }
  return null;
}
