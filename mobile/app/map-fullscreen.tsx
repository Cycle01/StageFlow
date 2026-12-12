// Full-screen map. On phones it rotates to landscape (expo-screen-orientation, works in store Expo Go) and goes
// back to portrait when closed. On web it asks the browser for full screen + landscape where supported.
import * as ScreenOrientation from 'expo-screen-orientation';
import { router } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FestivalMap } from '../components/map/FestivalMap';
import { EmergencyPanel, PlacePanel, RouteCard } from '../components/map/MapPanels';
import { useMapModel } from '../components/map/useMapModel';
import { gridToPx } from '../services/offline/walkRoute';
import { pinMySpot } from '../stores/position';
import { LazyFestivalMap3D as FestivalMap3D } from '../components/map3d/LazyMap3D';
import { Chip, Glass, HScroll, Icon, Label, LiquidFill } from '../components/ui/primitives';
import { MAP_FILTER_ICON, MAP_FILTERS } from '../selectors/map';
import { useSession } from '../stores/session';
import { useClock } from '../stores/live';
import { useCrowdQueue } from '../services/foodDirectory';
import { atHour, crowdModel } from '../services/crowdModel';
import { color, radius } from '../theme/tokens';

async function enterLandscape() {
  if (Platform.OS !== 'web') {
    await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
    return;
  }
  const doc = globalThis.document as (Document & { documentElement: HTMLElement }) | undefined;
  try {
    if (doc && !doc.fullscreenElement) await doc.documentElement.requestFullscreen?.();
    const orientation = (globalThis.screen as Screen & { orientation?: { lock?: (o: string) => Promise<void> } } | undefined)?.orientation;
    await orientation?.lock?.('landscape');
  } catch { /* Desktop browsers refuse the orientation lock; the map still fills the window. */ }
}

async function leaveLandscape() {
  if (Platform.OS !== 'web') {
    await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
    return;
  }
  const doc = globalThis.document;
  try { if (doc?.fullscreenElement) await doc.exitFullscreen(); } catch { /* already left */ }
}

export default function MapFullscreen() {
  const model = useMapModel();
  const { data, zoneId, route, emergency, ui: mapUi, pin } = model;
  const { festivalNow } = useClock();
  const crowdReports = useCrowdQueue((state) => state.reports);
  const crowdRemote = useCrowdQueue((state) => state.remote);
  const heat = mapUi.showHeat ? crowdModel(model.pack, atHour(festivalNow, mapUi.heatHour), crowdReports, crowdRemote) : null;
  const { showToast, setEmergency } = useSession();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    void enterLandscape();
    return () => { void leaveLandscape(); };
  }, []);
  const close = useCallback(() => {
    void leaveLandscape();
    // navigate (not back): returns to the Map tab even when the full-screen map was opened by a deep link.
    router.navigate('/map');
  }, []);
  const fallback = useCallback((reason: string) => { showToast(reason); mapUi.set({ viewMode: '2d' }); }, [showToast, mapUi]);

  const side = { left: Math.max(insets.left, 12), right: Math.max(insets.right, 12) };
  return <View style={styles.root}>
    {mapUi.viewMode === '3d'
      ? <FestivalMap3D fill data={data} zoneId={zoneId} highlightStages={mapUi.filter === 'Stages'} route={route} emergency={emergency}
        onSelect={model.select} focus={mapUi.focus} onFallback={fallback} onFullscreen={close} fullscreenIcon="minimize-2" />
      : <FestivalMap fill data={data} zoneId={zoneId} highlightStages={mapUi.filter === 'Stages'} route={route} emergency={emergency}
        showOfficial={mapUi.showOfficial} selected={pin} onSelect={model.select} focus={mapUi.focus}
        myPosition={model.start ? { ...gridToPx(model.start.x, model.start.y), source: model.start.source } : null}
        placing={model.position.placing} heat={heat}
        onPlace={(at) => { pinMySpot(at, model.pack); showToast('Spot pinned · routes start here until GPS takes over'); }}
        onFullscreen={close} fullscreenIcon="minimize-2" />}

    <View style={[styles.top, { top: Math.max(insets.top, 10), ...side }]} pointerEvents="box-none">
      <Glass style={styles.bar} intensity={40}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close full-screen map" onPress={close} style={styles.barButton}>
          {({ pressed }) => <><LiquidFill pressed={pressed} /><Icon name="arrow-left" size={18} /></>}
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Switch 2D / 3D" style={styles.barButton}
          onPress={() => mapUi.set({ viewMode: mapUi.viewMode === '2d' ? '3d' : '2d' })}>
          {({ pressed }) => <><LiquidFill pressed={pressed} /><Label variant="caption">{mapUi.viewMode === '2d' ? '3D' : '2D'}</Label></>}
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={emergency ? 'Leave emergency mode' : 'Emergency mode'} style={styles.barButton}
          onPress={() => setEmergency(!emergency)}>
          {({ pressed }) => <><LiquidFill pressed={pressed} /><Icon name="alert-triangle" size={17} tint={emergency ? color.crimson : color.text} /></>}
        </Pressable>
      </Glass>
      {!emergency && <HScroll style={styles.chipRow} contentContainerStyle={styles.chips}>
        {MAP_FILTERS.map((item) => <Chip key={item} title={MAP_FILTER_ICON[item] ? `${MAP_FILTER_ICON[item]} ${item}` : item}
          selected={mapUi.filter === item} onPress={() => mapUi.set({ filter: item, showOfficial: true })} />)}
        <Chip title={mapUi.showOfficial ? 'NIBIRU places ✓' : 'NIBIRU places'} selected={mapUi.showOfficial}
          onPress={() => mapUi.set({ showOfficial: !mapUi.showOfficial })} />
      </HScroll>}
    </View>

    <View style={[styles.side, { bottom: Math.max(insets.bottom, 12), left: side.left }]} pointerEvents="box-none">
      <EmergencyPanel model={model} compact />
      <RouteCard model={model} compact />
      <PlacePanel model={model} compact />
    </View>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#B8EFA3' },
  top: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 10 },
  bar: { flexDirection: 'row', borderRadius: radius.pill, padding: 3, gap: 3 },
  barButton: { width: 44, height: 44, borderRadius: radius.md, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  // Solid strip so the filter chips stay readable over the bright official map.
  chipRow: { flexShrink: 1, backgroundColor: '#1A1020E6', borderRadius: radius.pill },
  chips: { gap: 8, alignItems: 'center', padding: 4 },
  side: { position: 'absolute', width: 340, maxWidth: '46%', gap: 8 },
});
