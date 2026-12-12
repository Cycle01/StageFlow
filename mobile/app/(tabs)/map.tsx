import { router, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useCallback } from 'react';
import { gridToPx } from '../../services/offline/walkRoute';
import { clearMySpot, loadPosition, pinMySpot, startGps, stopGps, usePosition } from '../../stores/position';
import { StyleSheet, View } from 'react-native';
import { FestivalMap } from '../../components/map/FestivalMap';
import { EmergencyPanel, PlacePanel, RouteCard, walkText } from '../../components/map/MapPanels';
import { useMapModel } from '../../components/map/useMapModel';
import { LazyFestivalMap3D as FestivalMap3D } from '../../components/map3d/LazyMap3D';
import { CrowdQueueSheet } from '../../components/sheets/CrowdQueueSheet';
import { ReportQueueSheet } from '../../components/sheets/ReportQueueSheet';
import { brandById, useCrowdQueue } from '../../services/foodDirectory';
import { atHour, crowdModel } from '../../services/crowdModel';
import { useClock } from '../../stores/live';
import { OfflineBanner } from '../../components/ui/Header';
import { Action, Chip, HScroll, Label, Panel, Pill, RoundButton, Screen, Segments, TitleBar, ui } from '../../components/ui/primitives';
import { MAP_FILTER_ICON, MAP_FILTERS, selectRoute } from '../../selectors/map';
import { useSession, type MapTarget } from '../../stores/session';
import { color, queueColor, radius } from '../../theme/tokens';

export default function MapScreen() {
  const model = useMapModel();
  const { pack, live, data, zoneId, route, emergency, ui: mapUi, pin, here } = model;
  const { showToast, setEmergency } = useSession();
  const { position, start } = model;
  const { festivalNow } = useClock();
  const crowdReports = useCrowdQueue((state) => state.reports);
  const crowdRemote = useCrowdQueue((state) => state.remote);
  const heat = mapUi.showHeat ? crowdModel(pack, atHour(festivalNow, mapUi.heatHour), crowdReports, crowdRemote) : null;
  const myPx = start ? { ...gridToPx(start.x, start.y), source: start.source } : null;

  // GPS only while the map is on screen (battery). The pinned spot is used whenever there is no good fix.
  useFocusEffect(useCallback(() => {
    void loadPosition();
    void startGps(pack);
    return () => stopGps();
  }, [pack]));
  const onPlace = useCallback((at: { x: number; y: number }) => {
    pinMySpot(at, pack);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    showToast('Spot pinned · routes start here until GPS takes over');
  }, [pack, showToast]);
  const gpsText = position.gpsStatus === 'on' && start?.source === 'gps' ? 'GPS on'
    : position.gpsStatus === 'denied' ? 'GPS off (permission)'
    : position.gpsStatus === 'outside' ? 'GPS: outside the venue'
    : position.gpsStatus === 'searching' || position.gpsStatus === 'asking' ? 'Looking for GPS…' : 'No GPS';

  const handle3DFallback = useCallback((reason: string) => {
    showToast(reason);
    mapUi.set({ viewMode: '2d' });
  }, [showToast, mapUi]);

  // With nothing selected, suggest the open food stand with the shortest projected queue.
  const suggestion = pin || route || emergency ? null : pack.vendors.filter((item) => item.is_open && item.category === 'food')
    .map((item) => ({ item, minutes: live.vendors.find((q) => q.vendor_id === item.id)?.queue_minutes_projected }))
    .filter((row): row is { item: typeof row.item; minutes: number } => row.minutes != null)
    .sort((a, b) => a.minutes - b.minutes || a.item.id.localeCompare(b.item.id))[0] ?? null;
  const suggestionRoute = suggestion && selectRoute(pack, zoneId, { kind: 'vendor', id: suggestion.item.id });
  const reporting = mapUi.reportId ? pack.vendors.find((item) => item.id === mapUi.reportId) : null;

  return <Screen safeTop contentContainerStyle={{ gap: 16 }}>
    <TitleBar title="Map" note={`You are at ${here?.name ?? 'an unknown spot'} · change`}
      onNotePress={() => useSession.setState({ zonePicker: true })}
      action={<View style={ui.row}><RoundButton icon="users" label="Crowd: heatmap and queues" onPress={() => router.navigate('/crowd')} /><RoundButton icon="alert-triangle" label={emergency ? 'Leave emergency mode' : 'Emergency mode: exits and help'}
        tint={emergency ? color.crimson : color.textMuted} onPress={() => {
          setEmergency(!emergency);
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
        }} /></View>} />
    <OfflineBanner />
    {!emergency && <HScroll contentContainerStyle={styles.chips} style={styles.chipRow}>
      {MAP_FILTERS.map((item) => <Chip key={item} title={item} icon={MAP_FILTER_ICON[item] as never}
        selected={mapUi.filter === item} onPress={() => mapUi.set({ filter: item, showOfficial: true })} />)}
    </HScroll>}
    <View style={styles.positionBar}>
      <View style={{ flex: 1, gap: 2 }}>
        <Label variant="micro" tint={start ? color.cyan : color.textMuted}>
          {start?.source === 'gps' ? 'Your position · GPS' : start ? 'Your pinned spot' : 'Your position'}
        </Label>
        <Label variant="caption" tint={color.textMuted} numberOfLines={2}>
          {position.placing ? 'Tap the map where you are standing.'
            : start?.source === 'manual' ? `Routes start from your pin · ${gpsText}`
            : start?.source === 'gps' ? 'Routes start from your GPS position'
            : `${gpsText} · long-press the 2D map to pin your spot`}
        </Label>
      </View>
      {position.manual && !position.placing
        ? <Chip title="Clear pin" icon="x" selected={false} onPress={clearMySpot} />
        : <Chip title={position.placing ? 'Cancel' : 'Pin my spot'} icon="map-pin" selected={position.placing}
          onPress={() => { usePosition.setState({ placing: !position.placing }); if (mapUi.viewMode === '3d') mapUi.set({ viewMode: '2d' }); }} />}
    </View>
    <View style={ui.row}>
      <View style={{ flex: 1 }}>
        <Segments options={[{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }] as const}
          value={mapUi.viewMode} onChange={(viewMode) => mapUi.set({ viewMode })} />
      </View>
      <Chip title={mapUi.showOfficial ? 'NIBIRU places ✓' : 'NIBIRU places'} selected={mapUi.showOfficial}
        onPress={() => mapUi.set({ showOfficial: !mapUi.showOfficial })} />
    </View>
    {mapUi.viewMode === '2d' && <Chip icon="thermometer" selected={mapUi.showHeat} onPress={() => mapUi.set({ showHeat: !mapUi.showHeat })}
      title={mapUi.showHeat ? `Crowd heat · ${mapUi.heatHour == null ? 'now' : `${String(mapUi.heatHour).padStart(2, '0')}:00`}` : 'Show crowd heat'} />}
    {mapUi.viewMode === '3d'
      ? <FestivalMap3D data={data} zoneId={zoneId} highlightStages={mapUi.filter === 'Stages'} route={route}
        emergency={emergency} onSelect={model.select} focus={mapUi.focus} onFallback={handle3DFallback}
        onFullscreen={() => router.push('/map-fullscreen')} />
      : <FestivalMap data={data} zoneId={zoneId} highlightStages={mapUi.filter === 'Stages'} route={route} emergency={emergency}
        showOfficial={mapUi.showOfficial} selected={pin} onSelect={model.select} focus={mapUi.focus}
        myPosition={myPx} placing={position.placing} onPlace={onPlace} heat={mapUi.showHeat ? heat : null}
        onFullscreen={() => router.push('/map-fullscreen')} />}
    <EmergencyPanel model={model} />
    <RouteCard model={model} />
    <PlacePanel model={model} />
    {suggestion && <Panel style={styles.place}>
      <View style={{ gap: 4 }}>
        <Label variant="micro" tint={color.accent2}>Shortest queue near you</Label>
        <Label style={styles.placeName}>{suggestion.item.name}</Label>
      </View>
      <View style={ui.wrap}>
        <Pill tint={queueColor[live.vendors.find((q) => q.vendor_id === suggestion.item.id)?.level ?? 'unknown']}>{suggestion.minutes}m queue</Pill>
        {suggestionRoute && <Pill tint={color.cyan}>{walkText(suggestionRoute)}</Pill>}
      </View>
      <Action title="Start route" disabled={!suggestionRoute} onPress={() => {
        const target: MapTarget = { kind: 'vendor', id: suggestion.item.id };
        mapUi.set({ walkingTo: target, focus: { x: suggestion.item.x, y: suggestion.item.y } });
      }} />
    </Panel>}
    {mapUi.crowdId && <CrowdQueueSheet brandId={mapUi.crowdId} name={brandById(mapUi.crowdId)?.name ?? 'Stand'} onClose={() => mapUi.set({ crowdId: null })} />}
    {reporting && <ReportQueueSheet vendorId={reporting.id} vendorName={reporting.name} onClose={() => mapUi.set({ reportId: null })} />}
  </Screen>;
}

const styles = StyleSheet.create({
  chipRow: { marginHorizontal: -24 },
  chips: { gap: 10, alignItems: 'center', paddingHorizontal: 24 },
  place: { gap: 14, borderRadius: radius.md },
  positionBar: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.md, borderWidth: 1,
    borderColor: color.hairline, backgroundColor: color.surface },
  placeName: { fontFamily: 'Inter_700', fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: color.text },
});
