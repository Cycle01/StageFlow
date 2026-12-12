import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { FestivalMap } from '../../components/map/FestivalMap';
import { FestivalMap3D } from '../../components/map3d/FestivalMap3D';
import { ReportQueueSheet } from '../../components/sheets/ReportQueueSheet';
import { OfflineBanner } from '../../components/ui/Header';
import { Action, Card, Chip, Icon, IconButton, Label, Panel, Pill, RoundButton, Screen, Segments, TitleBar, ui } from '../../components/ui/primitives';
import { activeOffers, buildNowPlaying } from '../../selectors/live';
import { describeTarget, MAP_FILTERS, selectMap, selectRoute, type MapFilter } from '../../selectors/map';
import { localTime } from '../../services/clock';
import { openMenu } from '../../services/navigation';
import { useFestival } from '../../stores/festival';
import { useClock, useLive } from '../../stores/live';
import { useSession, type MapTarget } from '../../stores/session';
import { color, queueColor, radius } from '../../theme/tokens';
import type { Point } from '../../types/api';

export default function MapScreen() {
  const pack = useFestival((state) => state.pack);
  const live = useLive((state) => state.data);
  const { zoneId, chooseZone, mapTarget, offlineForced, networkDown, showToast } = useSession();
  const { realNow, festivalNow } = useClock();
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  const [filter, setFilter] = useState<MapFilter>('All');
  const [pin, setPin] = useState<MapTarget | null>(null);
  const [walkingTo, setWalkingTo] = useState<MapTarget | null>(null);
  const [focus, setFocus] = useState<Point | null>(null);
  const [reportId, setReportId] = useState<string | null>(null);

  const handle3DFallback = useCallback((reason: string) => {
    showToast(reason);
    setViewMode('2d');
  }, [showToast]);

  const handleSelect3D = useCallback((target: MapTarget) => {
    setPin(target);
    const described = describeTarget(pack, target);
    if (described) setFocus({ x: described.point.x, y: described.point.y });
  }, [pack]);

  useEffect(() => {
    if (!mapTarget) return;
    const target = describeTarget(pack, mapTarget);
    if (target) {
      setFilter('All');
      setPin(mapTarget);
      setWalkingTo(mapTarget);
      setFocus({ x: target.point.x, y: target.point.y });
    }
    useSession.setState({ mapTarget: null });
  }, [mapTarget, pack]);

  const data = selectMap(pack, live, filter, realNow);
  const route = selectRoute(pack, zoneId, walkingTo);
  const point = pin && describeTarget(pack, pin);
  const pinRoute = selectRoute(pack, zoneId, pin);
  const vendor = pin?.kind === 'vendor' ? pack.vendors.find((item) => item.id === pin.id) : null;
  const poi = pin?.kind === 'poi' ? pack.pois.find((item) => item.id === pin.id) : null;
  const zone = point && pack.zones.find((item) => item.id === point.zoneId);
  const queue = vendor && live.vendors.find((item) => item.vendor_id === vendor.id);
  const offer = vendor && activeOffers(live, realNow).find((item) => item.vendor_id === vendor.id);
  const stage = zone?.kind === 'stage' ? buildNowPlaying(pack, festivalNow).find((item) => item.stageZoneId === zone.id) : null;
  const zonePlaces = zone && [...pack.vendors, ...pack.pois].filter((item) => item.zone_id === zone.id);
  const reporting = reportId && pack.vendors.find((item) => item.id === reportId);
  const offline = offlineForced || networkDown;
  const here = pack.zones.find((item) => item.id === zoneId);
  // With nothing selected, suggest the open food stand with the shortest projected queue.
  const suggestion = pin ? null : pack.vendors.filter((item) => item.is_open && item.category === 'food')
    .map((item) => ({ item, minutes: live.vendors.find((q) => q.vendor_id === item.id)?.queue_minutes_projected }))
    .filter((row): row is { item: typeof row.item; minutes: number } => row.minutes != null)
    .sort((a, b) => a.minutes - b.minutes || a.item.id.localeCompare(b.item.id))[0] ?? null;
  const suggestionRoute = suggestion && selectRoute(pack, zoneId, { kind: 'vendor', id: suggestion.item.id });
  const suggestionZone = suggestion && pack.zones.find((item) => item.id === suggestion.item.zone_id);

  return <Screen safeTop contentContainerStyle={{ gap: 20 }}>
    <TitleBar title="Map" note={`You are at ${here?.name ?? 'an unknown spot'}`}
      onNotePress={() => useSession.setState({ zonePicker: true })}
      action={<RoundButton icon="navigation" label="Center on my location" tint={color.accent} onPress={() => {
        if (here) setFocus({ x: here.x, y: here.y });
      }} />} />
    <OfflineBanner />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipRow}>
      {MAP_FILTERS.map((item) => <Chip key={item} title={item} selected={filter === item} onPress={() => setFilter(item)} />)}
    </ScrollView>
    <Segments
      options={[{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }] as const}
      value={viewMode}
      onChange={setViewMode}
    />
    {viewMode === '3d'
      ? <FestivalMap3D data={data} zoneId={zoneId} highlightStages={filter === 'Stages'} route={route} onSelect={handleSelect3D} focus={focus} onFallback={handle3DFallback} />
      : <FestivalMap data={data} zoneId={zoneId} highlightStages={filter === 'Stages'} route={route} onSelect={setPin} focus={focus} />}
    {route && <Card style={[ui.between, styles.route]}><Icon name="navigation" tint={color.accent} />
      <View style={{ flex: 1 }}>
        <Label variant="micro" tint={color.accent}>Walking route</Label>
        <Label variant="caption">{route.walking_minutes} min walk to {route.destination}</Label>
      </View>
      <IconButton icon="x" label="Clear route" onPress={() => setWalkingTo(null)} />
    </Card>}
    {pin && point && <Panel style={styles.place}>
      <View style={ui.between}>
        <View style={{ flex: 1, gap: 4 }}>
          <Label style={styles.placeName}>{point.name}</Label>
          {zone && <Label variant="caption" tint={color.textMuted}>{pin.kind === 'zone' ? 'Festival zone' : zone.name}</Label>}
        </View>
        <IconButton icon="x" label="Close" tint={color.textMuted} onPress={() => setPin(null)} />
      </View>
      <View style={ui.wrap}>
        {vendor && <Pill tint={queueColor[queue?.level ?? 'unknown']}>
          {queue?.estimated_minutes == null ? 'Unknown queue' : `${queue.estimated_minutes}m queue`}
        </Pill>}
        {pinRoute && <Pill tint={color.cyan}>{pinRoute.walking_minutes} min walk</Pill>}
        {offer && <Pill tint={color.amber}>−{offer.discount_percent}%</Pill>}
      </View>
      {vendor && <Label variant="caption" tint={color.textMuted}>
        {queue?.source === 'crowd' ? `From ${queue.sample_size} reports` : queue?.source === 'organizer_override' ? 'Organizer update'
          : queue?.source === 'baseline' ? 'Typical estimate' : 'No data yet'}
        {queue?.updated_at && ` · updated ${localTime(queue.updated_at)}`}
        {queue?.queue_minutes_projected != null && queue.queue_minutes_projected !== queue.estimated_minutes
          && ` · projected ${queue.queue_minutes_projected} min`}
      </Label>}
      {pin.kind === 'zone' && stage && <Label variant="caption" tint={color.textMuted}>
        {stage.current?.artistName ?? 'Between sets'}{stage.next && ` · next ${stage.next.artistName} in ${stage.next.startsInMinutes} min`}
      </Label>}
      {pin.kind === 'zone' && !!zonePlaces?.length && <Label variant="caption" tint={color.textMuted}>
        {zonePlaces.map((item) => item.name).join(' · ')}
      </Label>}
      <Action title="Start route" disabled={!pinRoute} onPress={() => { setWalkingTo(pin); setPin(null); }} />
      <View style={ui.wrap}>
        {pin.kind === 'zone' && <Chip title="I'm here" selected={false} onPress={() => {
          chooseZone(pin.id); setPin(null); void Haptics.selectionAsync();
        }} />}
        {vendor && <Chip title="Open menu" selected={false} onPress={() => { setPin(null); openMenu(vendor.id); }} />}
        {vendor && <Chip title="Report queue" selected={false} onPress={() => {
          if (offline) showToast("You're offline — this needs a connection.");
          setReportId(vendor.id);
        }} />}
        {poi && ['first_aid', 'security'].includes(poi.category) && <Chip title="Emergency guidance" selected={false} onPress={() => {
          setPin(null);
          router.push('/emergency');
        }} />}
      </View>
    </Panel>}
    {suggestion && <Panel style={styles.place}>
      <View style={{ gap: 4 }}>
        <Label variant="micro" tint={color.accent2}>Shortest queue near you</Label>
        <Label style={styles.placeName}>{suggestion.item.name}</Label>
        {suggestionZone && <Label variant="caption" tint={color.textMuted}>{suggestionZone.name}</Label>}
      </View>
      <View style={ui.wrap}>
        <Pill tint={queueColor[live.vendors.find((q) => q.vendor_id === suggestion.item.id)?.level ?? 'unknown']}>{suggestion.minutes}m queue</Pill>
        {suggestionRoute && <Pill tint={color.cyan}>{suggestionRoute.walking_minutes} min walk</Pill>}
      </View>
      <Action title="Start route" disabled={!suggestionRoute} onPress={() => {
        const target = { kind: 'vendor' as const, id: suggestion.item.id };
        setWalkingTo(target);
        const where = describeTarget(pack, target);
        if (where) setFocus({ x: where.point.x, y: where.point.y });
      }} />
    </Panel>}
    {reporting && <ReportQueueSheet vendorId={reporting.id} vendorName={reporting.name} onClose={() => setReportId(null)} />}
  </Screen>;
}

const styles = StyleSheet.create({
  chipRow: { marginHorizontal: -24 },
  chips: { gap: 10, alignItems: 'center', paddingHorizontal: 24 },
  route: { paddingVertical: 8, borderColor: color.accent + '55' },
  place: { gap: 14, borderRadius: radius.md },
  placeName: { fontFamily: 'Inter_700', fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: color.text },
});
