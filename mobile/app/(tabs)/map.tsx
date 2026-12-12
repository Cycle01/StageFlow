import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { FestivalMap } from '../../components/map/FestivalMap';
import { EmergencyPanel, PlacePanel, RouteCard, walkText } from '../../components/map/MapPanels';
import { useMapModel } from '../../components/map/useMapModel';
import { FestivalMap3D } from '../../components/map3d/FestivalMap3D';
import { CrowdQueueSheet } from '../../components/sheets/CrowdQueueSheet';
import { ReportQueueSheet } from '../../components/sheets/ReportQueueSheet';
import { brandById } from '../../services/foodDirectory';
import { OfflineBanner } from '../../components/ui/Header';
import { Action, Chip, HScroll, Label, Panel, Pill, RoundButton, Screen, Segments, TitleBar, ui } from '../../components/ui/primitives';
import { MAP_FILTER_ICON, MAP_FILTERS, selectRoute } from '../../selectors/map';
import { useSession, type MapTarget } from '../../stores/session';
import { color, queueColor, radius } from '../../theme/tokens';

export default function MapScreen() {
  const model = useMapModel();
  const { pack, live, data, zoneId, route, emergency, ui: mapUi, pin, here } = model;
  const { showToast, setEmergency } = useSession();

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
      action={<RoundButton icon="alert-triangle" label={emergency ? 'Leave emergency mode' : 'Emergency mode: exits and help'}
        tint={emergency ? color.crimson : color.textMuted} onPress={() => {
          setEmergency(!emergency);
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
        }} />} />
    <OfflineBanner />
    {!emergency && <HScroll contentContainerStyle={styles.chips} style={styles.chipRow}>
      {MAP_FILTERS.map((item) => <Chip key={item} title={MAP_FILTER_ICON[item] ? `${MAP_FILTER_ICON[item]} ${item}` : item}
        selected={mapUi.filter === item} onPress={() => mapUi.set({ filter: item, showOfficial: true })} />)}
    </HScroll>}
    <View style={ui.row}>
      <View style={{ flex: 1 }}>
        <Segments options={[{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }] as const}
          value={mapUi.viewMode} onChange={(viewMode) => mapUi.set({ viewMode })} />
      </View>
      <Chip title={mapUi.showOfficial ? 'NIBIRU places ✓' : 'NIBIRU places'} selected={mapUi.showOfficial}
        onPress={() => mapUi.set({ showOfficial: !mapUi.showOfficial })} />
    </View>
    {mapUi.viewMode === '3d'
      ? <FestivalMap3D data={data} zoneId={zoneId} highlightStages={mapUi.filter === 'Stages'} route={route}
        emergency={emergency} onSelect={model.select} focus={mapUi.focus} onFallback={handle3DFallback}
        onFullscreen={() => router.push('/map-fullscreen')} />
      : <FestivalMap data={data} zoneId={zoneId} highlightStages={mapUi.filter === 'Stages'} route={route} emergency={emergency}
        showOfficial={mapUi.showOfficial} selected={pin} onSelect={model.select} focus={mapUi.focus}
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
  placeName: { fontFamily: 'Inter_700', fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: color.text },
});
