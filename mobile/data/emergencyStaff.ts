// Emergency help points that are not in the festival pack.
// Medical tents, police (MAI) and the help desk come from the official 2026 map legend
// (nibiru_places.generated.json, image pixels). Fire crews and stewards are DEMO positions only:
// their live positions are meant to come from the organizer panel (see docs/tasks/BOGDAN_backend_community.md).
export type StaffKind = 'medic' | 'police' | 'fire' | 'steward' | 'help_desk';
export interface StaffPoint { id: string; kind: StaffKind; name: string; px: number; py: number; demo: boolean }

export const DEMO_STAFF: StaffPoint[] = [
  { id: 'fire_nw_gate', kind: 'fire', name: 'Fire crew · NW gate (demo)', px: 1625, py: 545, demo: true },
  { id: 'fire_arena', kind: 'fire', name: 'Fire crew · Arena side (demo)', px: 2330, py: 1700, demo: true },
  { id: 'fire_se_gate', kind: 'fire', name: 'Fire crew · Beach gate (demo)', px: 3330, py: 1790, demo: true },
  { id: 'steward_plaza', kind: 'steward', name: 'Stewards · Central Plaza (demo)', px: 2420, py: 1180, demo: true },
  { id: 'steward_central', kind: 'steward', name: 'Stewards · Central Stage (demo)', px: 3120, py: 760, demo: true },
  { id: 'steward_food', kind: 'steward', name: 'Stewards · Food Corner East (demo)', px: 2900, py: 1120, demo: true },
];

export const STAFF_STYLE: Record<StaffKind, { label: string; glyph: string; tint: string }> = {
  medic: { label: 'Medical', glyph: '+', tint: '#FF4747' },
  police: { label: 'Police', glyph: 'P', tint: '#4F8BFF' },
  fire: { label: 'Fire crew', glyph: 'F', tint: '#FF8A1F' },
  steward: { label: 'Stewards', glyph: 'S', tint: '#FFD23F' },
  help_desk: { label: 'Help desk', glyph: 'i', tint: '#45D2FF' },
};
