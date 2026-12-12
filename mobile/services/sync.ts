import { AppState } from 'react-native';
import { useEffect } from 'react';
import { currentMockLive, getBootstrap, getLiveState, mockMode, toggleMockSurge } from './api';
import { festivalOffset } from './clock';
import { readCache, writeCache } from './storage';
import { useFestival } from '../stores/festival';
import { useLive } from '../stores/live';
import { defaultSettings, useSession } from '../stores/session';
import type { LiveState } from '../types/api';

let inFlight: Promise<void> | null = null;
let failures = 0;

function acceptLive(data: LiveState) {
  const now = Date.now();
  const previous = useLive.getState();
  const savedAt = new Date(now).toISOString();
  const clockOffset = festivalOffset(data.clock, now);
  const changed = !previous.savedAt || previous.data.state_version !== data.state_version;
  useLive.setState({ data, savedAt, clockOffset });
  if (changed) void writeCache('live', data);
  void writeCache('live_saved_at', savedAt);
  void writeCache('clock_offset_ms', clockOffset);
}

export function refreshLive() {
  const { hydrated, personaId, offlineForced } = useSession.getState();
  if (!hydrated || offlineForced) return Promise.resolve();
  if (inFlight) return inFlight;
  useLive.setState({ refreshing: true });
  // A poll attempts the network even when the last two requests failed.
  inFlight = getLiveState({ personaId }, useLive.getState().data)
    .then((data) => {
      if (useSession.getState().personaId !== personaId || useSession.getState().offlineForced) return;
      failures = 0;
      useSession.setState({ networkDown: false });
      acceptLive(data);
    })
    .catch(() => {
      if (useSession.getState().personaId !== personaId || useSession.getState().offlineForced) return;
      failures += 1;
      if (failures >= 2) useSession.setState({ networkDown: true });
    })
    .finally(() => {
      inFlight = null;
      useLive.setState({ refreshing: false });
    });
  return inFlight;
}

export function previewSurge() {
  if (!mockMode('liveState') || useSession.getState().offlineForced) return;
  toggleMockSurge();
  acceptLive(currentMockLive());
}

async function hydrate() {
  const [pack, live, savedAt, clockOffset, personaId, zoneId, settings, offlineForced, cooldowns, newsSeenAt] = await Promise.all([
    readCache('pack'), readCache('live'), readCache('live_saved_at'), readCache('clock_offset_ms'),
    readCache('persona_id'), readCache('zone_id'), readCache('settings'), readCache('offline_forced'),
    readCache('report_cooldowns'), readCache('news_last_seen_at'),
  ]);
  const seed = pack ?? useFestival.getState().pack;
  const persona = seed.personas.find((candidate) => candidate.id === (personaId ?? useSession.getState().personaId))
    ?? seed.personas[0];
  const zone = seed.zones.find((candidate) => candidate.id === zoneId);
  useFestival.setState({ pack: seed });
  if ((offlineForced || !mockMode('liveState')) && live) {
    useLive.setState({ data: live, savedAt, clockOffset: clockOffset ?? festivalOffset(live.clock) });
  }
  useSession.setState({
    personaId: persona.id, zoneId: zone?.id ?? persona.home_zone_id,
    settings: settings ?? defaultSettings(persona), offlineForced: offlineForced ?? false,
    cooldowns: cooldowns ?? {}, newsSeenAt, hydrated: true,
  });
}

export function useFestivalSync() {
  const hydrated = useSession((state) => state.hydrated);
  const personaId = useSession((state) => state.personaId);
  const offlineForced = useSession((state) => state.offlineForced);
  useEffect(() => { void hydrate(); }, []);
  useEffect(() => {
    if (!hydrated || offlineForced) return;
    let active = true;
    const lastLiveSync = useLive.getState().savedAt;
    const poll = () => {
      if (AppState.currentState === 'active' || AppState.currentState == null) void refreshLive();
    };
    void getBootstrap({ personaId }, useFestival.getState().pack).then((pack) => {
      if (!active) return;
      useFestival.setState({ pack });
      void writeCache('pack', pack);
      void writeCache('pack_saved_at', new Date().toISOString());
      if (useLive.getState().savedAt === lastLiveSync) acceptLive(pack.live);
    }).catch(() => { /* Keep the rendered pack when a background refresh fails. */ });
    poll();
    const interval = setInterval(poll, Number(process.env.EXPO_PUBLIC_LIVE_POLL_MS) || 5000);
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshLive();
    });
    return () => {
      active = false;
      clearInterval(interval);
      app.remove();
    };
  }, [hydrated, offlineForced, personaId]);
}
