import * as Haptics from 'expo-haptics';
import { openEmergencyMap } from './navigation';
import { AppState } from 'react-native';
import { useEffect } from 'react';
import { currentMockLive, getBootstrap, getLiveState, mockMode, toggleMockSurge } from './api';
import { festivalOffset } from './clock';
import { readCache, writeCache } from './storage';
import { pullQueueEstimates } from './queueSync';
import { flushOutbox } from '../stores/wallet';
import { useFestival } from '../stores/festival';
import { useLive } from '../stores/live';
import { defaultSettings, useSession } from '../stores/session';
import type { LiveState } from '../types/api';

let inFlight: Promise<void> | null = null;
let failures = 0;

/** Organizer actions that must reach the user right away: emergency broadcast and new flash sales. */
function announceChanges(previous: LiveState | null, data: LiveState) {
  const session = useSession.getState();
  const wasEmergency = Boolean(previous?.emergency?.active);
  const isEmergency = Boolean(data.emergency?.active);
  if (isEmergency && !wasEmergency) {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    try { openEmergencyMap(); } catch { session.setEmergency(true); }
    session.showToast(`🚨 ${data.emergency?.title || 'Emergency: follow the exits'}`);
  } else if (!isEmergency && wasEmergency) {
    session.setEmergency(false);
    session.showToast('All clear. The emergency is over.');
  }
  if (!previous) return;
  const known = new Set(previous.offers.map((offer) => offer.id));
  const fresh = data.offers.filter((offer) => !known.has(offer.id));
  if (fresh.length && !isEmergency) {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    session.showToast(`⚡ ${fresh[0].title}`);
  }
}

function acceptLive(data: LiveState) {
  const now = Date.now();
  const previous = useLive.getState();
  announceChanges(previous.savedAt ? previous.data : null, data);
  const savedAt = new Date(now).toISOString();
  const clockOffset = festivalOffset(data.clock, now);
  const changed = !previous.savedAt || previous.data.state_version !== data.state_version;
  // Same content (queues, offers, news, emergency) = keep the old object, so the map and lists don't
  // re-render on every 5-second poll; only the clock offset moves.
  const signature = (live: LiveState) => JSON.stringify({ ...live, clock: null });
  const same = !changed && signature(previous.data) === signature(data);
  if (same) useLive.setState({ savedAt, clockOffset });
  else useLive.setState({ data, savedAt, clockOffset });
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
      const wasDown = useSession.getState().networkDown;
      useSession.setState({ networkDown: false });
      acceptLive(data);
      // Back online: send what was saved offline (queue reports, expenses) and pull shared queue estimates.
      if (wasDown) void flushOutbox().catch(() => {});
      void pullQueueEstimates(wasDown).catch(() => {});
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
