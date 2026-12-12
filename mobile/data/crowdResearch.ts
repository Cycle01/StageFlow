// Where people gather at NIBIRU, from the two public-source research notes (13 Dec 2026):
//   "NIBIRU & Beach, Please! Spatial Heat & Footfall Analysis" and "Nibiru and Beach, Please! 2026: where people were".
// Each hotspot sits on the official map image (px/py in its 3840 × 2016 space, from data/nibiru_places.generated.json)
// and carries: a base level from the evidence (0–1), a 24-hour profile from the reported opening hours and peaks,
// how much it scales between Beach, Please! nights (155,000 peak) and the regular season (~50,000 peak), and where
// the evidence comes from. Levels are judgement from that evidence, not measurements; see services/crowdModel.ts.

export type Evidence = 'AUT' | 'ORG' | 'PRESS' | 'USER' | 'INFERRED';
export const EVIDENCE_LABEL: Record<Evidence, string> = {
  AUT: 'Authorities', ORG: 'Organiser', PRESS: 'Press', USER: 'Visitor reports', INFERRED: 'Inferred',
};

export interface Hotspot {
  id: string;
  name: string;
  px: number; py: number;
  /** Size of the heat pool in map pixels at full heat. */
  spread: number;
  base: number;
  /** 24 values, 00:00 … 23:00 local time: share of the base level at that hour. */
  hours: number[];
  /** Multiplier outside Beach, Please! (regular NIBIRU season). */
  season: number;
  /** A stage whose live set adds heat (pack zone id). */
  stageZoneId?: string;
  /** Official place ids whose crowd queue reports add heat. */
  stands?: string[];
  evidence: Evidence[];
  note: string;
  peak: string;
  approximate?: boolean;
}

// Hour profiles (index = hour). The site opens to the public at 17:00 in season; Beach, Please! runs into the morning.
const night = [0.95, 0.9, 0.75, 0.55, 0.35, 0.2, 0.1, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.1, 0.15, 0.25, 0.4, 0.55, 0.65, 0.75, 0.85, 0.95, 1];
const headliner = [1, 0.95, 0.8, 0.55, 0.3, 0.15, 0.05, 0, 0, 0, 0, 0, 0, 0, 0, 0.05, 0.1, 0.2, 0.3, 0.45, 0.6, 0.75, 0.9, 1];
const promenade = [0.85, 0.75, 0.55, 0.3, 0.15, 0.05, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.05, 0.2, 0.55, 0.7, 0.8, 0.9, 1, 1, 0.95];
const meals = [0.9, 0.85, 0.6, 0.35, 0.15, 0.05, 0, 0, 0, 0, 0, 0, 0.1, 0.15, 0.15, 0.15, 0.25, 0.5, 0.75, 0.95, 1, 0.85, 0.75, 0.8];
const gates = [0.35, 0.45, 0.55, 0.6, 0.45, 0.25, 0.1, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.1, 0.2, 0.45, 0.8, 1, 0.95, 0.75, 0.5, 0.35, 0.3, 0.3];
const exits = [0.6, 0.75, 0.9, 1, 0.85, 0.6, 0.35, 0.15, 0.05, 0.05, 0.05, 0.05, 0.05, 0.1, 0.25, 0.5, 0.75, 0.85, 0.7, 0.45, 0.3, 0.25, 0.3, 0.45];
const lidl = [0.85, 0.8, 0.55, 0.4, 0.3, 0.2, 0.1, 0.1, 0.35, 0.4, 0.45, 0.5, 0.55, 0.55, 0.5, 0.45, 0.4, 0.55, 0.6, 0.6, 0.65, 0.75, 0.9, 0.95];
const dinner = [0.35, 0.15, 0.05, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.1, 0.3, 0.55, 0.8, 1, 1, 0.85, 0.6];
const showQueue = [0.1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.1, 0.3, 0.7, 1, 0.8, 0.5, 0.3];
const rides = [0.05, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.05, 0.1, 0.3, 0.75, 0.95, 1, 1, 0.9, 0.45, 0.2];
const browse = [0.35, 0.15, 0.05, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.1, 0.35, 0.75, 0.9, 1, 0.95, 0.8, 0.6];

export const HOTSPOTS: Hotspot[] = [
  { id: 'arena', name: 'Nibiru Arena · main festival bowl', px: 2590, py: 1595, spread: 520, base: 1, hours: headliner, season: 0.6,
    stageZoneId: 'main_stage', evidence: ['ORG', 'AUT'], peak: 'Headliner sets, 21:00–02:00',
    note: '155,000 people at the Beach, Please! 2026 peak (Sat 11 July); front-of-stage crowding, dust and no phone signal at peak sets. On regular weekends the 30,000-capacity Arena holds about a fifth of that pressure.' },
  { id: 'central_stage', name: 'Center Stage · 33 m LED screen', px: 3195, py: 690, spread: 360, base: 0.8, hours: promenade, season: 0.8,
    stageZoneId: 'trap_stage', evidence: ['ORG', 'PRESS'], peak: 'Evenings, 21:00–01:00',
    note: 'Anchors the 50,000 m² Promenade; about 5,000 people gathered here at once for the 2026 World Cup final.' },
  { id: 'promenade_north', name: 'Promenada · central spine', px: 2900, py: 780, spread: 430, base: 0.85, hours: promenade, season: 0.85,
    evidence: ['ORG'], peak: 'After dark, 21:00–00:00',
    note: 'Absorbs most of the 42,000–50,000 daily season visitors; over 1M visits in the first 29 days. Opens 17:00, busier after dark.' },
  { id: 'promenade_square', name: 'Promenada · Piațeta Nibiru', px: 2802, py: 1110, spread: 360, base: 0.7, hours: promenade, season: 0.85,
    evidence: ['ORG', 'INFERRED'], peak: 'After dark, 21:00–00:00',
    note: 'The square on the Promenade between the shops, Space Theatre and The Fool; heat follows Promenade traffic.' },
  { id: 'food_qsr', name: 'Food Corner · KFC & Taco Bell', px: 2770, py: 862, spread: 300, base: 0.85, hours: meals, season: 0.85,
    stands: ['kfc', 'taco_bell', 'tacobell', 'the_food_story'], evidence: ['ORG', 'INFERRED'], peak: 'Dinner 19:00–21:00 and after the last set',
    note: 'Seasonal KFC and Taco Bell hubs ran from 8 July to 30 August; no per-outlet counts were published, so heat follows Promenade traffic. Queue times are a recurring consumer complaint.' },
  { id: 'food_dominos', name: "Food Corner · Domino's side", px: 2384, py: 760, spread: 250, base: 0.65, hours: meals, season: 0.85,
    stands: ['dominos'], evidence: ['ORG', 'INFERRED'], peak: 'Dinner 19:00–21:00',
    note: 'Part of the Promenade food court (30–40+ restaurants). Inferred from Promenade traffic.' },
  { id: 'gate_main', name: 'Main entrance · ticket checks', px: 1590, py: 525, spread: 300, base: 0.8, hours: gates, season: 0.7,
    evidence: ['PRESS'], peak: 'Opening, 17:00–19:00',
    note: 'Queues for ticket checks when the gates opened on 8 July.' },
  { id: 'gate_south', name: 'South-east entrance · tickets & lockers', px: 3330, py: 1860, spread: 300, base: 0.75, hours: gates, season: 0.7,
    evidence: ['PRESS'], peak: 'Opening, 17:00–19:00',
    note: 'Ticket office and lockers at the south-east fast-access gate; entry queues at opening.' },
  { id: 'parking_exit', name: 'Toward the main parking (approx.)', px: 3560, py: 1950, spread: 340, base: 0.9, hours: exits, season: 0.5,
    evidence: ['USER', 'AUT'], peak: 'Arrival 16:00–18:00, leaving 01:00–04:00', approximate: true,
    note: 'Long jams on two dirt roads with cars and people mixed; 2–3 hours to leave on the worst nights and 118 traffic fines on 11 July. Exact lot position is off this map.' },
  { id: 'lidl', name: 'Lidl seasonal store', px: 2160, py: 945, spread: 260, base: 0.6, hours: lidl, season: 0.8,
    evidence: ['ORG', 'USER'], peak: 'Late evening, 22:00–02:00 (festival gate)',
    note: 'Doubled to 1,024 m² for 2026; the inside gate takes overnight waves looking for water, bakery and ice cream. Spikes when it rains.' },
  { id: 'beraria', name: 'Berăria NIBIRU by Ursus', px: 1772, py: 730, spread: 230, base: 0.6, hours: dinner, season: 1,
    evidence: ['ORG'], peak: 'Dinner and live music, 20:00–22:00',
    note: 'About 1,000 seats with nightly live music, close to capacity at dinner time.' },
  { id: 'the_fool', name: 'The Fool · stand-up', px: 2940, py: 1299, spread: 170, base: 0.45, hours: showQueue, season: 1,
    evidence: ['ORG'], peak: 'Before shows, 19:00–21:00',
    note: 'Limited seating; queues form off the Promenade before each show.' },
  { id: 'rides', name: 'Amusement park & Ferris wheel', px: 2040, py: 720, spread: 320, base: 0.55, hours: rides, season: 1.1,
    evidence: ['ORG'], peak: '17:00–22:00',
    note: 'Ferris wheel, zipline and roller rink; most use from 17:00 to 22:00. Over 60% of early-season visitors were families with children.' },
  { id: 'museum_fashion', name: 'Muzeul Planetelor & Fashion District', px: 2300, py: 1300, spread: 280, base: 0.45, hours: browse, season: 1,
    evidence: ['ORG'], peak: '18:00–00:00',
    note: 'Slow, high-dwell browsing between the installations and shops.' },
  { id: 'courts', name: 'Basketball & padel courts', px: 2360, py: 827, spread: 170, base: 0.35, hours: rides, season: 1,
    evidence: ['ORG'], peak: '17:00–22:00',
    note: 'Fully booked in the evening (reservation in the app).' },
];

/** Beach, Please! 2026 by day (organiser attendance, authorities' medical cases), shown with the model. */
export const BP_2026_DAYS = [
  { day: 'Wed 8', people: 90_000, medical: null },
  { day: 'Thu 9', people: 134_000, medical: 177 },
  { day: 'Fri 10', people: null, medical: 359 },
  { day: 'Sat 11', people: 155_000, medical: 269 },
  { day: 'Sun 12', people: null, medical: null },
] as const;

export const RESEARCH_SOURCE = 'Public sources compiled 13 Dec 2026: organiser releases, Constanța authorities, press and visitor reports.';
