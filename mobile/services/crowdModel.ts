// Crowd heat model: how packed each researched hotspot (data/crowdResearch.ts) is right now.
//
//   heat = base × hourProfile(local time, interpolated between hours) × eventScale
//          + live set on that stage (+0.2) + crowd queue reports at its stands (up to +0.3)
//
// eventScale is 1 during Beach, Please! (the pack's festival dates: 155,000 peak) and the hotspot's `season` factor
// otherwise (regular NIBIRU nights, ~50,000 peak). The result is clamped to 0–1 and coloured from amber to deep red.
import { HOTSPOTS, type Hotspot } from '../data/crowdResearch';
import type { Bootstrap } from '../types/api';
import { brandForPlace, crowdEstimate, type CrowdReport, type RemoteEstimate } from './foodDirectory';

export interface HeatPoint extends Hotspot { heat: number; reasons: string[] }

/** Festival local time in fractional hours (Europe/Bucharest with EU summer time, no tz database needed). */
export function romaniaHour(now: number) {
  const d = new Date(now);
  const lastSunday = (month: number) => {
    const end = new Date(Date.UTC(d.getUTCFullYear(), month + 1, 0, 1));
    return end.getTime() - end.getUTCDay() * 86_400_000;
  };
  const offset = now >= lastSunday(2) && now < lastSunday(9) ? 3 : 2;
  const local = new Date(now + offset * 3_600_000);
  return local.getUTCHours() + local.getUTCMinutes() / 60;
}

/** The festival moment at local `hour` on the coming night (the current moment when hour is null). */
export function atHour(now: number, hour: number | null) {
  if (hour == null) return now;
  const ahead = (hour - romaniaHour(now) + 24) % 24;
  return now + ahead * 3_600_000;
}

const profileAt = (hours: number[], hour: number) => {
  const a = Math.floor(hour) % 24, b = (a + 1) % 24, f = hour - Math.floor(hour);
  return hours[a] * (1 - f) + hours[b] * f;
};

export function festivalMode(pack: Bootstrap, now: number): 'festival' | 'season' {
  return now >= Date.parse(pack.festival.starts_at) && now <= Date.parse(pack.festival.ends_at) ? 'festival' : 'season';
}

export function crowdModel(pack: Bootstrap, now: number, reports: Record<string, CrowdReport[] | undefined>,
  remote: Record<string, RemoteEstimate>): HeatPoint[] {
  const hour = romaniaHour(now);
  const mode = festivalMode(pack, now);
  const realNow = Date.now();
  return HOTSPOTS.map((spot) => {
    const reasons: string[] = [];
    let heat = spot.base * profileAt(spot.hours, hour) * (mode === 'festival' ? 1 : spot.season);
    if (spot.stageZoneId) {
      const set = pack.performances.find((p) => p.stage_zone_id === spot.stageZoneId
        && Date.parse(p.starts_at) <= now && now < Date.parse(p.ends_at));
      if (set) {
        heat += 0.2;
        reasons.push(`${pack.artists.find((a) => a.id === set.artist_id)?.name ?? 'A set'} is on now`);
      }
    }
    let longest = 0;
    for (const id of spot.stands ?? []) {
      const brand = brandForPlace(id);
      const queue = brand ? crowdEstimate(reports[brand.id], realNow, remote[brand.id]) : null;
      if (queue && queue.minutes > longest) longest = queue.minutes;
    }
    if (longest) {
      heat += Math.min(0.3, longest / 40);
      reasons.push(`Queue reports: ${longest} min`);
    }
    return { ...spot, heat: Math.max(0, Math.min(1, heat)), reasons };
  });
}

/** Heat → colour: warm amber when lively, orange when busy, red when packed. */
export function heatTint(heat: number) {
  return heat > 0.8 ? '#FF1F4B' : heat > 0.6 ? '#FF4D3D' : heat > 0.4 ? '#FF8A3D' : heat > 0.2 ? '#FFC24D' : '#7FE6D4';
}
export function heatWord(heat: number) {
  return heat > 0.8 ? 'Packed' : heat > 0.6 ? 'Very busy' : heat > 0.4 ? 'Busy' : heat > 0.2 ? 'Lively' : 'Calm';
}
