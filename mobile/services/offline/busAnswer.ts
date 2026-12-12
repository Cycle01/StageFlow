// On-device answer for festival bus questions (same data and card shape as backend/app/ai/bus_program.py),
// so the AI tab still knows the buses offline or without a server: where each line leaves from, the next
// departures in festival time, and a "Directions to the bus station" route on the map.
import program from '../../mocks/bus_program.json';
import type { AiResponse, ResultCard } from '../../types/ai';
import type { Bootstrap } from '../../types/api';
import { getRouteLocal } from './dijkstra';

type Line = (typeof program.lines)[number];
type BusCard = Extract<ResultCard, { type: 'bus_line' }>;

const GENERIC = /\b(bus|buses|autobuz|autobuze|autobuzul|shuttle|navet[ae]|microbuz)\b/;
const RETURN = /\b(back|return|home|hotel|leave|leaving|inapoi|intoarcere|acasa|cazare|plec|last|ultimul|ultima)\b/;
const OWN_WORDS = new Set(['home', 'hotel', 'back', 'return', 'acasa', 'cazare', 'inapoi']);

const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const has = (text: string, phrase: string) => new RegExp(`\\b${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(text);

function matchedStop(text: string) {
  let best: { len: number; name: string } | null = null;
  for (const stop of program.stops) for (const key of stop.keywords) {
    if (has(text, key) && (!best || key.length > best.len)) best = { len: key.length, name: stop.name };
  }
  return best?.name ?? null;
}

export function isBusQuestion(message: string) {
  const text = normalize(message);
  if (/\b(rideshare|taxi|uber|bolt)\b/.test(text)) return false;
  return GENERIC.test(text) || matchedStop(text) !== null
    || program.lines.some((line) => line.keywords.some((k) => !OWN_WORDS.has(k) && has(text, k)));
}

function relevantLines(text: string): Line[] {
  const byId = Object.fromEntries(program.lines.map((line) => [line.id, line])) as Record<string, Line>;
  const picked = program.lines.filter((line) => line.direction === 'to_festival' && line.keywords.some((k) => has(text, k)));
  const stop = matchedStop(text);
  if (RETURN.test(text) || (stop && !picked.length)) picked.unshift(byId.coast_return);
  else if (stop) picked.push(byId.coast_return);
  return picked.length ? picked : [byId.coast_return, byId.constanta_in, byId.mangalia_in, byId.otopeni_in];
}

/** Festival local time (Europe/Bucharest, EU summer-time rules) as minutes since midnight plus a day index. */
function romania(now: number) {
  const d = new Date(now);
  const lastSunday = (month: number) => {
    const end = new Date(Date.UTC(d.getUTCFullYear(), month + 1, 0, 1));
    return end.getTime() - ((end.getUTCDay() + 7) % 7) * 86_400_000;
  };
  const offset = now >= lastSunday(2) && now < lastSunday(9) ? 3 : 2;
  const local = new Date(now + offset * 3_600_000);
  return { minutes: local.getUTCHours() * 60 + local.getUTCMinutes() };
}

function upcoming(times: string[], nowMinutes: number, limit = 3) {
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const today = times.filter((t) => toMin(t) >= nowMinutes);
  if (today.length) return { times: today.slice(0, limit), tomorrow: false, inMinutes: toMin(today[0]) - nowMinutes };
  return { times: times.slice(0, limit), tomorrow: true, inMinutes: toMin(times[0]) + 1440 - nowMinutes };
}

export function busCards(message: string, pack: Bootstrap, zoneId: string, festivalNow: number): BusCard[] {
  const text = normalize(message);
  const station = program.station;
  const walk = getRouteLocal(pack.zone_edges, zoneId, station.zone_id)?.walking_minutes ?? 0;
  const { minutes } = romania(festivalNow);
  const stop = matchedStop(text);
  return relevantLines(text).map((line) => {
    const leaving = line.direction === 'from_festival';
    const lastFixed = Number(line.times[line.times.length - 1].slice(0, 2)) * 60;
    const onDemand = leaving && 'after' in line && !!line.after && minutes > lastFixed && minutes < 360;
    const next = onDemand ? { times: [], tomorrow: false, inMinutes: 0 } : upcoming(line.times, minutes);
    return {
      type: 'bus_line', line_id: line.id, direction: line.direction as BusCard['direction'], name: line.name, from_name: line.from,
      summary: line.summary, after: ('after' in line ? line.after : null) ?? null, next_departures: next.times, next_is_tomorrow: next.tomorrow,
      on_demand_now: onDemand, departs_in_minutes: next.times.length ? next.inMinutes : null, stop_name: leaving ? stop : null,
      station_zone_id: station.zone_id, station_name: station.name, walking_minutes: walk,
      catchable: onDemand || (leaving && next.inMinutes >= walk), source_url: program.source_url,
      actions: [{ type: 'show_path', to_zone_id: station.zone_id, from_zone_id: zoneId, label: 'Directions to the bus station' }],
    };
  });
}

export function busReply(cards: BusCard[]) {
  const card = cards[0];
  if (!card) return '';
  const deps = card.next_departures;
  let when = '';
  if (card.on_demand_now) when = 'They are running as often as needed right now, until 06:00.';
  else if (deps.length) {
    const tonight = card.next_is_tomorrow && Number(deps[0].slice(0, 2)) < 6;
    when = card.next_is_tomorrow && !tonight ? `The next one leaves tomorrow at ${deps[0]}`
      : tonight ? `The first one leaves tonight at ${deps[0]}`
        : card.departs_in_minutes != null && card.departs_in_minutes < 2 ? `One is leaving right now (${deps[0]})`
          : card.departs_in_minutes != null && card.departs_in_minutes < 90 ? `The next one leaves at ${deps[0]} (in ${card.departs_in_minutes} min)`
            : `The next one leaves at ${deps[0]}`;
    if (deps.length > 1) when += `, then ${deps.slice(1).join(', ')}`;
    if (card.after && card.direction === 'from_festival') when += `, ${card.after}`;
    when += '.';
  }
  if (card.direction === 'from_festival') {
    const [town, where] = (card.stop_name ?? '').split(' · ');
    const to = card.stop_name ? ` to ${where ? `${town} (${where})` : town}` : '';
    return `Return buses${to} leave from the festival bus station, ${card.walking_minutes} min walk from you. ${when} I can route you there on the map.`;
  }
  const others = cards.slice(1, 3).map((c) => c.name).join(', ');
  return `${card.name}: ${card.summary}. It arrives at the festival bus station. ${when}${others ? ` Also: ${others}.` : ''}`;
}

/** A full AI answer for a bus question, built on the phone. */
export function localBusAnswer(message: string, pack: Bootstrap, zoneId: string, festivalNow: number): AiResponse {
  const results = busCards(message, pack, zoneId, festivalNow);
  return {
    request_id: `local-bus-${festivalNow}`, reply: busReply(results), transcript: null, results, actions: [],
    constraints: null, meta: { recommendation_recorded: false, fallback_reason: 'on_device_bus_program' },
  };
}
