import { useLocalSearchParams } from 'expo-router';
import { Image, StyleSheet, View } from 'react-native';
import { PHOTOS } from '../data/placePhotos';
import { Bars, FlipText, LiveDot, Reveal } from '../components/ui/motion';
import { Action, Card, Icon, Label, Pill, Screen, ui } from '../components/ui/primitives';
import { buildDepartures } from '../selectors/live';
import { localTime, minutesUntil } from '../services/clock';
import { openMap } from '../services/navigation';
import { formatRon } from '../services/offline/foodFilter';
import { useFestival } from '../stores/festival';
import { useClock } from '../stores/live';
import { useSession } from '../stores/session';
import { color, radius } from '../theme/tokens';

const LINE_TINT: Record<string, string> = { shuttle: color.accent, bus: color.cyan, rideshare: color.amber };
const lineCode = (route: { id: string; kind: string }) =>
  route.kind === 'rideshare' ? 'TX' : route.kind === 'bus' ? 'BUS' : route.id.split('_')[0].toUpperCase();

export default function TransportScreen() {
  const { routeId } = useLocalSearchParams<{ routeId?: string }>();
  const pack = useFestival((state) => state.pack);
  const zoneId = useSession((state) => state.zoneId);
  const { festivalNow } = useClock();
  const routes = buildDepartures(pack, zoneId, festivalNow);
  const displayed = routeId ? routes.filter((route) => route.id === routeId) : routes;

  // Board rows: every upcoming departure across routes, soonest first.
  const board = routes.flatMap((route) => route.departures.slice(0, 3).map((departure) => ({ route, departure })))
    .sort((a, b) => Date.parse(a.departure.departs_at) - Date.parse(b.departure.departs_at)).slice(0, 6);
  const next = board.find((row) => row.departure.catchable) ?? board[0];

  // Crowd estimate at the pickup: people leave after sets end, so count set endings per 30 min slot.
  const slotMs = 30 * 60_000;
  const firstSlot = Math.floor(festivalNow / slotMs) * slotMs;
  const slots = Array.from({ length: 8 }, (_, index) => firstSlot + index * slotMs);
  const crowd = slots.map((start) => pack.performances.filter((set) => {
    const end = Date.parse(set.ends_at);
    return end >= start - slotMs && end < start + slotMs;
  }).length);
  const calmest = slots[crowd.indexOf(Math.min(...crowd))];

  return <Screen contentContainerStyle={{ gap: 18 }}>
    <View style={{ gap: 4 }}>
      <Label variant="displayXl" accessibilityRole="header">Getting home</Label>
      <Label variant="caption" tint={color.textMuted}>Festival timetable · Europe/Bucharest · works offline</Label>
    </View>
    <Image source={PHOTOS.transport} style={styles.banner} resizeMode="cover" accessibilityLabel="Festival shuttle bus" />

    {next && <Reveal><Card tint={LINE_TINT[next.route.kind] ?? color.accent} style={styles.next}>
      <View style={ui.between}>
        <View style={ui.row}><LiveDot tint={color.mint} /><Label variant="micro" tint={color.mint}>Next you can catch</Label></View>
        <Label variant="micro" tint={color.textMuted}>{next.departure.time}</Label>
      </View>
      <View style={styles.nextRow}>
        <View style={{ flex: 1, gap: 4 }}>
          <Label style={styles.nextName} numberOfLines={2}>{next.route.destination || next.route.name}</Label>
          <Label variant="caption" tint={color.textMuted}>{next.route.name}{next.route.walkingMinutes != null ? ` · ${next.route.walkingMinutes} min walk to pickup` : ''}</Label>
        </View>
        <View style={styles.bigMinutes}>
          <FlipText text={String(Math.max(0, minutesUntil(next.departure.departs_at, festivalNow)))} style={styles.bigNumber} />
          <Label variant="micro" tint={color.textMuted}>min</Label>
        </View>
      </View>
      <Action title="Route to pickup" icon="navigation" onPress={() => openMap({ id: next.route.pickup_poi_id, kind: 'poi' })} />
    </Card></Reveal>}

    <Reveal index={1}><Card style={styles.board}>
      <View style={[ui.between, styles.boardHead]}>
        <Label variant="micro" tint={color.accent2}>Departures</Label>
        <Label variant="micro" tint={color.textMuted}>Min</Label>
      </View>
      {!board.length && <Label tint={color.textMuted} style={{ padding: 16 }}>No more scheduled departures tonight.</Label>}
      {board.map(({ route, departure }, index) => <View key={departure.id} style={[styles.row, index > 0 && styles.divider, !departure.catchable && { opacity: 0.55 }]}>
        <View style={[styles.line, { backgroundColor: LINE_TINT[route.kind] ?? color.accent }]}><Label style={styles.lineText}>{lineCode(route)}</Label></View>
        <View style={{ flex: 1 }}>
          <Label style={styles.dest} numberOfLines={1}>{route.destination || route.name}</Label>
          <Label variant="caption" tint={departure.catchable ? color.textMuted : color.amber} style={{ fontSize: 12 }}>
            {departure.time}{departure.is_last_of_night ? ' · last trip' : ''}{departure.catchable ? '' : ' · too far to catch'}
          </Label>
        </View>
        <View style={styles.flap}><FlipText text={String(Math.max(0, minutesUntil(departure.departs_at, festivalNow))).padStart(2, '0')} style={styles.flapText} /></View>
      </View>)}
    </Card></Reveal>

    <Reveal index={2}><Card style={{ gap: 10 }}>
      <View style={ui.between}>
        <Label variant="micro" tint={color.accent2}>Crowd at pickups</Label>
        <Label variant="micro" tint={color.textMuted}>Estimate</Label>
      </View>
      <Bars values={crowd.map((value) => value + 0.4)} labels={slots.map((slot) => localTime(new Date(slot).toISOString()))}
        tint={color.accent} highlight={0} height={80} format={(v) => `${Math.round(v - 0.4)} sets ending`} />
      <Label variant="caption" tint={color.textMuted}>
        Busiest right after sets end. Calmest from {localTime(new Date(calmest).toISOString())}. Bars are estimated from set end times.
      </Label>
    </Card></Reveal>

    {displayed.map((route, index) => <Reveal key={route.id} index={index + 3}><Card tint={LINE_TINT[route.kind]} style={{ paddingTop: 20 }}>
      <View style={ui.between}>
        <Label variant="displayLg" style={{ flex: 1 }}>{route.name}</Label>
        <Icon name={route.kind === 'rideshare' ? 'map-pin' : 'truck'} tint={LINE_TINT[route.kind] ?? color.accent} />
      </View>
      <View style={ui.wrap}>
        {route.walkingMinutes != null && <Pill tint={color.cyan}>{route.walkingMinutes} min to pickup</Pill>}
        <Pill>{route.fare_bani !== null ? formatRon(route.fare_bani) : 'No fixed fare'}</Pill>
      </View>
      {route.kind === 'rideshare' && <Label variant="caption" tint={color.textMuted}>Pick up at Gate B. Order in your own rideshare app.</Label>}
      {!route.departures.length && route.kind !== 'rideshare' && <Label tint={color.textMuted}>No more scheduled departures.</Label>}
      <Action title="Pickup on map" icon="map-pin" secondary onPress={() => openMap({ id: route.pickup_poi_id, kind: 'poi' })} />
    </Card></Reveal>)}
  </Screen>;
}

const styles = StyleSheet.create({
  banner: { width: '100%', height: 170, borderRadius: radius.lg, borderWidth: 1, borderColor: color.hairline },
  next: { gap: 14, paddingTop: 22 },
  nextRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  nextName: { fontFamily: 'Anton_400', fontSize: 30, lineHeight: 34, textTransform: 'uppercase', color: color.text },
  bigMinutes: { alignItems: 'center', backgroundColor: color.canvas, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 6,
    borderWidth: 1, borderColor: color.hairline },
  bigNumber: { fontFamily: 'Anton_400', fontSize: 44, lineHeight: 50, color: color.accent, fontVariant: ['tabular-nums'] },
  board: { padding: 0, gap: 0 },
  boardHead: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderColor: color.hairline },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderColor: color.hairline },
  line: { minWidth: 40, paddingHorizontal: 6, paddingVertical: 5, borderRadius: radius.sm, alignItems: 'center' },
  lineText: { fontFamily: 'Inter_700', fontSize: 12, color: color.onAccent, letterSpacing: 0.5 },
  dest: { fontFamily: 'Inter_700', fontSize: 15, color: color.text },
  flap: { backgroundColor: '#0A050A', borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 4, minWidth: 46, alignItems: 'center',
    borderWidth: 1, borderColor: color.hairline },
  flapText: { fontFamily: 'Anton_400', fontSize: 22, lineHeight: 28, color: color.accent, fontVariant: ['tabular-nums'] },
});
