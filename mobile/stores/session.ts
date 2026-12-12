import { create } from 'zustand';
import { bundledPack } from '../services/api';
import { writeCache } from '../services/storage';
import type { Persona, SessionSettings } from '../types/api';

export type EmergencyKind = 'medical' | 'fire' | 'security' | 'lost' | 'evacuate';

/** 'official' = a place, partner, facility or help point from the official NIBIRU map layer (data/nibiru_places.generated.json, data/emergencyStaff.ts). */
export type MapTarget = { id: string; kind: 'zone' | 'vendor' | 'poi' | 'official' };
const defaultPersona = bundledPack.personas.find((persona) => persona.id === process.env.EXPO_PUBLIC_DEFAULT_PERSONA_ID)
  ?? bundledPack.personas[0];
export const defaultSettings = (persona: Persona): SessionSettings => ({
  dietary: persona.dietary,
  favorite_artist_ids: persona.favorite_artist_ids,
  wallet_access: persona.wallet_access_default,
});

interface SessionStore {
  personaId: string;
  zoneId: string;
  settings: SessionSettings;
  offlineForced: boolean;
  networkDown: boolean;
  hydrated: boolean;
  cooldowns: Record<string, string>;
  newsSeenAt: string | null;
  zonePicker: boolean;
  mapTarget: MapTarget | null;
  toast: string | null;
  /** Emergency mode: the map dims, shows exit routes and help staff; set by the AI, the Emergency screen or the map. */
  emergency: boolean;
  /** What the emergency is: decides where the red route goes (first aid by default). */
  emergencyKind: EmergencyKind;
  setEmergencyKind: (kind: EmergencyKind) => void;
  setEmergency: (on: boolean) => void;
  chooseZone: (id: string) => void;
  choosePersona: (persona: Persona) => void;
  toggleOffline: () => void;
  setCooldown: (personaId: string, vendorId: string, timestamp: string) => void;
  showToast: (message: string) => void;
}

let toastTimeout: ReturnType<typeof setTimeout>;
export const useSession = create<SessionStore>((set, get) => ({
  personaId: defaultPersona.id,
  zoneId: defaultPersona.home_zone_id,
  settings: defaultSettings(defaultPersona),
  offlineForced: false,
  networkDown: false,
  hydrated: false,
  cooldowns: {},
  newsSeenAt: null,
  zonePicker: false,
  mapTarget: null,
  toast: null,
  emergency: false,
  emergencyKind: 'medical',
  setEmergencyKind: (kind) => set({ emergencyKind: kind }),
  setEmergency: (on) => set(on ? { emergency: true } : { emergency: false, emergencyKind: 'medical' }),
  chooseZone: (id) => {
    set({ zoneId: id, zonePicker: false });
    void writeCache('zone_id', id);
  },
  choosePersona: (persona) => {
    if (get().personaId === persona.id) return;
    const settings = defaultSettings(persona);
    set({ personaId: persona.id, zoneId: persona.home_zone_id, mapTarget: null, settings });
    void writeCache('persona_id', persona.id);
    void writeCache('zone_id', persona.home_zone_id);
    void writeCache('settings', settings);
  },
  toggleOffline: () => {
    const offlineForced = !get().offlineForced;
    set({ offlineForced });
    void writeCache('offline_forced', offlineForced);
  },
  setCooldown: (personaId, vendorId, timestamp) => {
    const cooldowns = { ...get().cooldowns, [`${personaId}:${vendorId}`]: timestamp };
    set({ cooldowns });
    void writeCache('report_cooldowns', cooldowns);
  },
  showToast: (message) => {
    clearTimeout(toastTimeout);
    set({ toast: message });
    toastTimeout = setTimeout(() => set({ toast: null }), 3500);
  },
}));
