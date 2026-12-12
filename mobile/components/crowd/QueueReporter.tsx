// Queue reporter (Crowd tab): one place to say how long the line is at any NIBIRU stand.
// Reports go to the backend (every phone + the organizer's "Queue reports" tab); offline they wait on the phone.
import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { BrandBadge } from '../ui/BrandBadge';
import { LiveDot } from '../ui/motion';
import { Action, Card, Chip, HScroll, Icon, Label, Pill, ui } from '../ui/primitives';
import { localTime } from '../../services/clock';
import {
  crowdEstimate, FOOD_BRANDS, lastReportAt, nearestStand, useCrowdQueue, type FoodBrand, type QueueBucket,
} from '../../services/foodDirectory';
import { openMap, openMenu } from '../../services/navigation';
import { flushQueueReports, pullQueueEstimates } from '../../services/queueSync';
import { useFestival } from '../../stores/festival';
import { useSession } from '../../stores/session';
import { color, queueColor, radius, type } from '../../theme/tokens';

const BUCKETS: { value: QueueBucket; label: string; hint: string; tint: string }[] = [
  { value: '0-5', label: '0–5', hint: 'Walk up', tint: queueColor.short },
  { value: '5-10', label: '5–10', hint: 'Short', tint: queueColor.moderate },
  { value: '10-20', label: '10–20', hint: 'Long', tint: color.amber },
  { value: '20+', label: '20+', hint: 'Very long', tint: queueColor.surge },
];
const NOTES = ['Moving fast', 'Moving slowly', 'Card only', 'Item sold out', 'Extra till open'];
const COOLDOWN_MS = 2 * 60_000;

function ReportPanel({ brand, onDone }: { brand: FoodBrand; onDone: () => void }) {
  const report = useCrowdQueue((state) => state.report);
  const reports = useCrowdQueue((state) => state.reports[brand.id]);
  const showToast = useSession((state) => state.showToast);
  const offline = useSession((state) => state.offlineForced || state.networkDown);
  const pack = useFestival((state) => state.pack);
  const zoneId = useSession((state) => state.zoneId);
  const [bucket, setBucket] = useState<QueueBucket | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const last = lastReportAt(reports);
  const wait = last ? Math.ceil((COOLDOWN_MS - (Date.now() - Date.parse(last))) / 60_000) : 0;
  const stand = nearestStand(brand, pack, zoneId);

  const send = () => {
    if (!bucket) return;
    report(brand.id, bucket, { note: note ?? undefined, standId: stand?.id ?? null });
    void flushQueueReports();
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    showToast(offline ? 'Saved · sent when you have signal' : 'Thanks! Everyone sees it now');
    onDone();
  };

  return <Animated.View style={styles.panel} entering={FadeInDown.duration(260).easing(Easing.out(Easing.cubic))} exiting={FadeOut.duration(140)}>
    {wait > 0 && <Label variant="caption" tint={color.amber}>You reported this stand a moment ago. Again in {wait} min.</Label>}
    <View style={styles.buckets}>
      {BUCKETS.map((item) => {
        const on = bucket === item.value;
        return <Pressable key={item.value} accessibilityRole="button" accessibilityState={{ selected: on }}
          accessibilityLabel={`${item.label} minutes, ${item.hint}`} disabled={wait > 0}
          onPress={() => { setBucket(item.value); void Haptics.selectionAsync().catch(() => {}); }}
          style={({ pressed }) => [styles.bucket, { borderColor: item.tint + (on ? 'FF' : '55') }, on && { backgroundColor: item.tint + '33' },
            pressed && { transform: [{ scale: 0.96 }] }, wait > 0 && { opacity: 0.4 }]}>
          <Label style={[styles.bucketNumber, { color: on ? item.tint : color.text }]}>{item.label}</Label>
          <Label variant="micro" tint={color.textMuted}>{item.hint}</Label>
        </Pressable>;
      })}
    </View>
    <HScroll contentContainerStyle={{ gap: 8 }}>
      {NOTES.map((item) => <Chip key={item} title={item} selected={note === item} onPress={() => setNote(note === item ? null : item)} />)}
    </HScroll>
    <View style={ui.row}>
      <Action title={bucket ? 'Send report' : 'Pick the wait'} icon="send" disabled={!bucket || wait > 0} style={{ flex: 1 }} onPress={send} />
      {stand && <Action title="Route" icon="navigation" secondary onPress={() => openMap({ kind: 'official', id: stand.id })} />}
    </View>
  </Animated.View>;
}

export function QueueReporter() {
  const pack = useFestival((state) => state.pack);
  const zoneId = useSession((state) => state.zoneId);
  const offline = useSession((state) => state.offlineForced || state.networkDown);
  const reports = useCrowdQueue((state) => state.reports);
  const remote = useCrowdQueue((state) => state.remote);
  const remoteAt = useCrowdQueue((state) => state.remoteAt);
  const pending = useCrowdQueue((state) => state.pending.length);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    void pullQueueEstimates(true);
    const timer = setInterval(() => void pullQueueEstimates(), 15_000);
    return () => clearInterval(timer);
  }, []));

  const rows = useMemo(() => FOOD_BRANDS
    .filter((brand) => brand.positions.length > 0)
    .filter((brand) => !query.trim() || brand.name.toLowerCase().includes(query.trim().toLowerCase()))
    .map((brand) => ({ brand, stand: nearestStand(brand, pack, zoneId), queue: crowdEstimate(reports[brand.id], Date.now(), remote[brand.id]) }))
    .sort((a, b) => (a.stand?.metres ?? 1e9) - (b.stand?.metres ?? 1e9)), [pack, zoneId, reports, remote, query]);
  const busiest = rows.filter((row) => row.queue).sort((a, b) => b.queue!.minutes - a.queue!.minutes).slice(0, 6);

  return <View style={{ gap: 16 }}>
    <View style={{ gap: 4 }}><Label variant="displayLg" accessibilityRole="header">Queue reporter</Label>
      <Label variant="caption" tint={color.textMuted}>How long is the line? Two taps, shared live with everyone and the organizer.</Label></View>
    <View style={[ui.row, { gap: 8, flexWrap: 'wrap' }]}>
      {offline ? <Pill tint={color.amber} icon="wifi-off">Offline · reports wait on your phone</Pill>
        : <View style={[ui.row, { gap: 6 }]}><LiveDot /><Label variant="caption" tint={color.textMuted}>
          Live{remoteAt ? ` · updated ${localTime(remoteAt)}` : ''}</Label></View>}
      {pending > 0 && <Pill tint={color.amber}>{pending} waiting to send</Pill>}
    </View>

    {busiest.length > 0 && <View style={{ gap: 10 }}>
      <Label variant="micro" tint={color.accent2}>Longest lines now</Label>
      <HScroll contentContainerStyle={{ gap: 10 }}>
        {busiest.map(({ brand, queue }, index) => <Animated.View key={brand.id} entering={FadeInDown.delay(index * 60).duration(320)}><Pressable onPress={() => setOpen(brand.id)} accessibilityRole="button"
          style={[styles.busy, { borderColor: queueColor[queue!.level] + '88' }]}>
          <Label style={[styles.busyMinutes, { color: queueColor[queue!.level] }]}>{queue!.minutes}<Label variant="caption" tint={color.textMuted}> min</Label></Label>
          <Label variant="caption" numberOfLines={1}>{brand.name}</Label>
          <Label variant="micro" tint={color.textMuted}>{queue!.count} report{queue!.count > 1 ? 's' : ''}</Label>
        </Pressable></Animated.View>)}
      </HScroll>
    </View>}

    <View style={styles.search}>
      <Icon name="search" size={16} tint={color.textMuted} />
      <TextInput value={query} onChangeText={setQuery} placeholder="Find a stand" placeholderTextColor={color.textMuted}
        accessibilityLabel="Find a stand" style={styles.searchInput} autoCorrect={false} />
    </View>
    <Label variant="micro" tint={color.textMuted}>Nearest first</Label>

    {rows.map(({ brand, stand, queue }, index) => {
      const expanded = open === brand.id;
      return <Animated.View key={brand.id} layout={LinearTransition.springify().damping(18).stiffness(180)}
        entering={index < 10 ? FadeInDown.delay(120 + index * 45).duration(380).easing(Easing.out(Easing.cubic)) : FadeIn}>
        <Card style={[styles.row, expanded && { borderColor: color.accent + '88' }]}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel={`${brand.name}, report queue`}
          onPress={() => setOpen(expanded ? null : brand.id)} style={[ui.row, { gap: 12 }]}>
          <BrandBadge brand={brand} size={44} />
          <View style={{ flex: 1, gap: 2 }}>
            <Label style={styles.name} numberOfLines={1}>{brand.name}</Label>
            <Label variant="caption" tint={color.textMuted} numberOfLines={1}>
              {stand ? `${stand.minutes} min walk` : 'Position unknown'}
              {queue ? ` · last report ${localTime(queue.last)}${queue.shared ? '' : ' (this phone)'}` : ' · no reports yet'}
            </Label>
          </View>
          {queue ? <Pill tint={queueColor[queue.level]}>{queue.minutes} min</Pill> : <Icon name="plus-circle" size={20} tint={color.accent} />}
        </Pressable>
        {expanded && <ReportPanel brand={brand} onDone={() => setOpen(null)} />}
        {expanded && brand.menu.length > 0 && <Pressable onPress={() => openMenu(brand.id)} accessibilityRole="link">
          <Label variant="caption" tint={color.accent}>See the menu</Label>
        </Pressable>}
        </Card>
      </Animated.View>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  panel: { gap: 12, paddingTop: 6 },
  buckets: { flexDirection: 'row', gap: 8 },
  bucket: { flex: 1, minHeight: 72, borderRadius: radius.md, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', gap: 2,
    backgroundColor: color.glass },
  bucketNumber: { fontFamily: 'Anton_400', fontSize: 22, lineHeight: 28 },
  busy: { width: 120, padding: 12, gap: 2, borderRadius: radius.md, borderWidth: 1, backgroundColor: color.surface },
  busyMinutes: { fontFamily: 'Anton_400', fontSize: 28, lineHeight: 34 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderRadius: radius.pill, paddingHorizontal: 16,
    backgroundColor: color.glass, borderWidth: 1, borderColor: color.hairline },
  searchInput: { ...type.body, flex: 1, color: color.text, paddingVertical: 10 },
  row: { gap: 10 },
  name: { fontFamily: 'Inter_700', fontSize: 16, lineHeight: 21, color: color.text },
});
