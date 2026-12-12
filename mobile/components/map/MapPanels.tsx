import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Linking, StyleSheet, View } from 'react-native';
import { placePhoto } from '../../data/placePhotos';
import { STAFF_STYLE } from '../../data/emergencyStaff';
import { localTime } from '../../services/clock';
import { brandForPlace, crowdEstimate, FOOD_CATEGORIES, useCrowdQueue } from '../../services/foodDirectory';
import { formatRon } from '../../services/offline/foodFilter';
import { BrandBadge } from '../ui/BrandBadge';
import { openMenu } from '../../services/navigation';
import { EMERGENCY_KINDS } from '../../selectors/map';
import { useSession } from '../../stores/session';
import { color, queueColor, radius } from '../../theme/tokens';
import { Action, Card, Chip, Icon, IconButton, Label, Panel, Pill, ui } from '../ui/primitives';
import { ROUTE_COLOR } from './FestivalMap';
import type { useMapModel } from './useMapModel';
import { displayName } from '../../services/text';
import { Photo } from '../ui/Photo';

type Model = ReturnType<typeof useMapModel>;
const KIND_LABEL: Record<string, string> = {
  food: 'Food · official stand', coffee: 'Coffee', bar: 'Bar', shop: 'Shop', beauty: 'Beauty', activity: 'Activity',
  entertainment: 'Entertainment', venue: 'Venue', medical: 'Medical', toilets: 'Toilets', entrance: 'Entrance', service: 'Service',
  partner: 'Partner', sport: 'Sport court', lidl: 'Lidl', police: 'Police (MAI)', help_desk: 'Help desk', atm: 'ATM', top_up: 'Top-up point', locker: 'Lockers',
  tickets: 'Tickets', vip: 'VIP zone', deposit: 'Cup deposit', fire: 'Fire crew', steward: 'Stewards', medic: 'Medical',
};

/** Distance + minutes in one line. Minutes come from the zone graph (same as backend/AI), metres from the drawn path. */
export function walkText(route: { walking_minutes: number; walk: { metres: number } | null } | null) {
  if (!route) return null;
  return route.walk ? `${route.walk.metres} m · ${route.walking_minutes} min walk` : `${route.walking_minutes} min walk`;
}

export function RouteCard({ model, compact }: { model: Model; compact?: boolean }) {
  const { route, ui: mapUi } = model;
  if (!route || model.emergency) return null;
  return <Card style={[ui.between, styles.route, compact && styles.compact]}>
    <View style={[styles.routeDot, { backgroundColor: ROUTE_COLOR }]}><Icon name="navigation" size={16} tint="#FFFFFF" /></View>
    <View style={{ flex: 1 }}>
      <Label variant="micro" tint={color.cyan}>Walking route · follows the walkways</Label>
      <Label variant="caption" numberOfLines={1}>To {route.destination}</Label>
      <Label variant="caption" tint={color.textMuted}>{walkText(route)}</Label>
    </View>
    <IconButton icon="x" label="Clear route" onPress={() => mapUi.set({ walkingTo: null })} />
  </Card>;
}

export function EmergencyPanel({ model, compact }: { model: Model; compact?: boolean }) {
  const { emergency, pack, live } = model;
  const { showToast, setEmergency, setEmergencyKind } = useSession();
  if (!emergency) return null;
  const primary = emergency.primary;
  const broadcast = live.emergency?.active ? live.emergency : null;
  const liveStaff = (live.staff ?? []).length > 0;
  const exit = emergency.exits[0];
  const number = pack.constants.emergency_number;
  const helpers = (['medic', 'police', 'fire', 'steward', 'help_desk'] as const)
    .map((kind) => emergency.staff.find((item) => item.kind === kind)).filter((item): item is NonNullable<typeof item> => !!item);
  return <Card tint={color.crimson} style={[styles.emergency, compact && styles.compact]}>
    <View style={ui.between}>
      <Label variant="micro" tint={color.crimson}>{broadcast ? 'Organizer emergency broadcast' : 'Emergency mode'}</Label>
      <IconButton icon="x" label="Leave emergency mode" onPress={() => { setEmergency(false); void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); }} />
    </View>
    {broadcast && <View style={{ gap: 2 }}>
      <Label variant="displayMd" tint={color.crimson}>{broadcast.title}</Label>
      {!!broadcast.body && <Label variant="caption">{broadcast.body}</Label>}
    </View>}
    {!broadcast && <View style={{ gap: 6 }}>
      <Label variant="caption" tint={color.textMuted}>What's happening?</Label>
      <View style={ui.wrap}>
        {EMERGENCY_KINDS.map((item) => <Chip key={item.value} title={item.label} icon={item.icon as never} selected={emergency.kind === item.value}
          onPress={() => { setEmergencyKind(item.value); void Haptics.selectionAsync().catch(() => {}); }} />)}
      </View>
    </View>}
    {primary && <View style={{ gap: 4 }}>
      <Label variant="micro" tint={color.crimson}>{primary.label}</Label>
      <Label variant="displayMd">{primary.name}</Label>
      <Label variant="caption" tint={color.textMuted}>
        {primary.metres != null ? `${primary.metres} m · about ${Math.max(1, Math.round(primary.metres / 70))} min` : ''} · follow the red line
      </Label>
    </View>}
    {exit && !primary?.exit && !compact && <Label variant="caption" tint={color.textMuted}>
      If you need to leave: {exit.name}{exit.walk ? ` · ${exit.walk.metres} m` : ''} (green dashed line)
    </Label>}
    {!compact && <View style={ui.wrap}>
      {helpers.map((item) => <Pill key={item.id} tint={STAFF_STYLE[item.kind].tint}>{STAFF_STYLE[item.kind].label} · {item.distanceMetres} m</Pill>)}
    </View>}
    <View style={ui.row}>
      <Action title={`Call ${number}`} icon="phone" style={{ flex: 1 }} onPress={() => {
        void Linking.openURL(`tel:${number}`).catch(() => showToast(`Dial ${number} from a phone.`));
      }} />
      {emergency.nearestMedic && <Action title="Nearest medic" icon="plus-square" secondary style={{ flex: 1 }}
        onPress={() => model.ui.set({ focus: emergency.nearestMedic!.grid, pin: { kind: emergency.nearestMedic!.id.startsWith('fac_') || emergency.nearestMedic!.demo ? 'official' : 'poi', id: emergency.nearestMedic!.id } })} />}
    </View>
    {!compact && <Label variant="caption" tint={color.textMuted}>
      {liveStaff ? 'Medical tents and police are from the official map. Fire crews and stewards are live positions from the organizer.'
        : 'Medical tents and police are from the official map. Fire crews and stewards are demo positions until the organizer panel shares live ones.'}
    </Label>}
  </Card>;
}

export function PlacePanel({ model, compact }: { model: Model; compact?: boolean }) {
  const { pin, point, vendor, poi, official, zone, queue, offer, stage, pinRoute, offline, ui: mapUi, startRoute } = model;
  const { chooseZone, showToast } = useSession();
  const reports = useCrowdQueue((state) => state.reports);
  const remote = useCrowdQueue((state) => state.remote);
  if (!pin || !point) return null;
  const close = () => mapUi.set({ pin: null });
  const brand = official && ['food', 'coffee', 'bar'].includes(official.kind) ? brandForPlace(official.id) : null;
  if (brand) {
    const crowd = crowdEstimate(reports[brand.id], Date.now(), remote[brand.id]);
    return <Panel style={[styles.place, compact && styles.compact]}>
      <View style={[ui.row, { gap: 12 }]}>
        <BrandBadge brand={brand} size={compact ? 40 : 50} />
        <View style={{ flex: 1, gap: 2 }}>
          <Label style={styles.placeName} numberOfLines={1}>{brand.name}</Label>
          <Label variant="caption" tint={color.textMuted}>{FOOD_CATEGORIES[brand.category].label}
            {brand.price_min != null ? ` · from ${formatRon(brand.price_min)}` : ''}</Label>
        </View>
        <IconButton icon="x" label="Close" tint={color.textMuted} onPress={close} />
      </View>
      <View style={ui.wrap}>
        <Pill tint={crowd ? queueColor[crowd.level] : color.textMuted} icon="users">{crowd ? `${crowd.minutes} min queue` : 'No queue reports yet'}</Pill>
        {pinRoute && <Pill tint={color.cyan}>{walkText(pinRoute)}</Pill>}
      </View>
      {!compact && brand.menu.slice(0, 3).map((item) => <View key={item.id} style={ui.between}>
        <Label variant="caption" style={{ flex: 1 }} numberOfLines={1}>{item.name}</Label>
        <Label variant="caption" tint={color.accent}>{item.approx ? '~' : ''}{formatRon(item.price_bani)}</Label>
      </View>)}
      <View style={ui.row}>
        <Action title="Menu" icon="book-open" style={{ flex: 1 }} onPress={() => { close(); openMenu(brand.id); }} />
        <Action title="Route" icon="navigation" secondary style={{ flex: 1 }} disabled={!pinRoute} onPress={() => startRoute(pin)} />
        <Action title="Queue" icon="users" secondary style={{ flex: 1 }} onPress={() => mapUi.set({ crowdId: brand.id })} />
      </View>
    </Panel>;
  }
  const photo = placePhoto(point.name);
  return <Panel style={[styles.place, compact && styles.compact]}>
    {photo && !compact && <Photo source={photo} height={130} radius={radius.sm} />}
    <View style={ui.between}>
      <View style={{ flex: 1, gap: 4 }}>
        <Label style={styles.placeName} numberOfLines={2}>{displayName(point.name)}</Label>
        <Label variant="caption" tint={color.textMuted}>
          {official ? KIND_LABEL[official.kind] ?? 'Official map' : pin.kind === 'zone' ? 'Festival zone' : zone?.name}
        </Label>
      </View>
      <IconButton icon="x" label="Close" tint={color.textMuted} onPress={close} />
    </View>
    <View style={ui.wrap}>
      {vendor && <Pill tint={queueColor[queue?.level ?? 'unknown']}>{queue?.estimated_minutes == null ? 'Unknown queue' : `${queue.estimated_minutes}m queue`}</Pill>}
      {pinRoute && <Pill tint={color.cyan}>{walkText(pinRoute)}</Pill>}
      {offer && <Pill tint={color.amber}>−{offer.discount_percent}%</Pill>}
      {official?.demo && <Pill tint={color.amber}>Demo position</Pill>}
    </View>
    {vendor && !compact && <Label variant="caption" tint={color.textMuted}>
      {queue?.source === 'crowd' ? `From ${queue.sample_size} reports` : queue?.source === 'organizer_override' ? 'Organizer update'
        : queue?.source === 'baseline' ? 'Typical estimate' : 'No data yet'}
      {queue?.updated_at && ` · updated ${localTime(queue.updated_at)}`}
    </Label>}
    {stage && <Label variant="caption" tint={color.textMuted}>
      {stage.current?.artistName ?? 'Between sets'}{stage.next && ` · next ${stage.next.artistName} in ${stage.next.startsInMinutes} min`}
    </Label>}
    <View style={ui.row}>
      <Action title="Start route" icon="navigation" style={{ flex: 1 }} disabled={!pinRoute} onPress={() => startRoute(pin)} />
      {vendor && <Action title="Menu" secondary style={{ flex: 1 }} onPress={() => { close(); openMenu(vendor.id); }} />}
    </View>
    {!compact && <View style={ui.wrap}>
      {pin.kind === 'zone' && <Chip title="I'm here" selected={false} onPress={() => { chooseZone(pin.id); close(); }} />}
      {vendor && <Chip title="Report queue" selected={false} onPress={() => {
        if (offline) { showToast("You're offline — this needs a connection."); return; }
        mapUi.set({ pin: null, reportId: vendor.id });
      }} />}
      {poi && ['first_aid', 'security'].includes(poi.category) && <Chip title="Emergency guidance" selected={false} onPress={() => { close(); router.push('/emergency'); }} />}
    </View>}
  </Panel>;
}

const styles = StyleSheet.create({
  route: { paddingVertical: 10, borderColor: ROUTE_COLOR + '88' },
  routeDot: { width: 34, height: 34, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  emergency: { gap: 10, borderColor: color.crimson + '99' },
  place: { gap: 12, borderRadius: radius.md },
  placePhoto: { width: '100%', height: 130, borderRadius: radius.sm },
  placeName: { fontFamily: 'Inter_700', fontSize: 21, lineHeight: 27, letterSpacing: -0.4, color: color.text },
  // Full-screen map: panels float over the map, so they are solid to stay readable.
  compact: { padding: 12, gap: 8, backgroundColor: '#1A1020F2' },
});
