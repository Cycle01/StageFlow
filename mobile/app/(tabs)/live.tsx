import { router } from 'expo-router';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { OfflineBanner } from '../../components/ui/Header';
import { Action, Card, Icon, Label, Panel, Pill, RoundButton, Screen, Sparkle, type IconName, ui } from '../../components/ui/primitives';
import { selectLiveTab } from '../../selectors/live';
import { localTime } from '../../services/clock';
import { openMap, openMenu } from '../../services/navigation';
import { mockMode } from '../../services/api';
import { previewSurge, refreshLive } from '../../services/sync';
import { useFestival } from '../../stores/festival';
import { useClock, useLive } from '../../stores/live';
import { useSession } from '../../stores/session';
import { aurora, color, radius } from '../../theme/tokens';

type LiveVM = ReturnType<typeof selectLiveTab>;
const showStage = (id: string) => openMap({ id, kind: 'zone' });

function TopBar({ unread }: { unread: boolean }) {
  return <View style={ui.between}>
    <Pressable accessibilityRole="button" accessibilityLabel="StageFlow"
      accessibilityHint={mockMode('liveState') ? 'Long press to toggle the demo surge' : undefined}
      onLongPress={previewSurge} style={styles.brand}>
      <Sparkle size={28} />
      <Label style={styles.logotype}>STAGEFLOW</Label>
    </Pressable>
    <View style={[ui.row, { gap: 10 }]}>
      <RoundButton icon="bell" label={unread ? 'Festival news, unread' : 'Festival news'} onPress={() => router.push('/news')} />
      {unread && <View style={styles.unread} pointerEvents="none" />}
      <RoundButton icon="settings" label="Settings" tint={color.textMuted} onPress={() => router.push('/settings')} />
    </View>
  </View>;
}

function Hero({ hero }: { hero: LiveVM['hero'] }) {
  if (hero.kind !== 'performance') {
    const message = hero.kind === 'before' ? `Festival starts in ${hero.days} days`
      : hero.kind === 'played' ? 'Your favourites have played tonight' : 'Pick your favourite artists';
    return <Panel style={styles.hero}>
      <Label variant="micro" tint={color.accent2}>Tonight</Label>
      <Label style={styles.heroTitle}>{message}</Label>
      {hero.kind === 'none' && <Action title="Choose favourites" onPress={() => router.push('/settings')} style={{ alignSelf: 'flex-start' }} />}
    </Panel>;
  }
  return <Panel style={styles.hero}>
    <View style={ui.between}>
      <Label variant="micro" tint={color.accent2}>{hero.live ? 'Playing now' : hero.favorite ? 'Up next for you' : 'Next performance'}</Label>
      {hero.favorite && <Pill tint={color.mint}>Favourite</Pill>}
    </View>
    <View style={{ gap: 6 }}>
      <Label accessibilityRole="header" style={styles.heroTitle} numberOfLines={2}>{hero.artistName}</Label>
      <Label tint="#E9CCDD">{hero.stageName} · {hero.startsAt}–{hero.endsAt}</Label>
    </View>
    <View style={styles.heroFoot}>
      <View>
        <Label variant="micro" tint={color.textMuted}>{hero.live ? 'Live until' : 'Starts in'}</Label>
        {hero.live
          ? <Label style={styles.heroNumber}>{hero.endsAt}</Label>
          : <Label style={styles.heroNumber}>{hero.minutes}<Label style={styles.heroUnit} tint={color.textMuted}> min</Label></Label>}
      </View>
      <Action onPress={() => showStage(hero.stageId)}
        title={hero.walkingMinutes == null ? 'View on map' : `Route · ${hero.walkingMinutes} min`} />
    </View>
  </Panel>;
}

function NowPlaying({ stages }: { stages: LiveVM['stages'] }) {
  return <View style={{ gap: 14 }}>
    <Label accessibilityRole="header" variant="displayLg" style={styles.h2}>Now playing</Label>
    <Card style={styles.stages}>
      {stages.map((stage, index) => <Pressable accessibilityRole="button" key={stage.stageZoneId}
        accessibilityLabel={`${stage.stageName}: ${stage.current?.artistName ?? 'between sets'}`}
        onPress={() => showStage(stage.stageZoneId)} style={({ pressed }) => [styles.stage, index > 0 && styles.stageDivider, pressed && { opacity: 0.72 }]}>
        <Label variant="micro" tint={color.textMuted} numberOfLines={1}>{stage.stageName}</Label>
        <Label style={styles.artist} numberOfLines={2}>{stage.current?.artistName ?? 'Between sets'}{stage.current?.isFavorite ? ' ★' : ''}</Label>
        <View style={styles.progress}>
          <View style={[styles.progressFill, { width: `${stage.current?.progressPercent ?? 0}%`, backgroundColor: aurora[index % 2] }]} />
        </View>
      </Pressable>)}
    </Card>
  </View>;
}

function Tile({ name, text, icon, tint, onPress, dot }: {
  name: string; text: string; icon: IconName; tint: string; onPress: () => void; dot?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={`${name}. ${text}`} onPress={onPress}
    style={({ pressed }) => [{ flex: 1 }, pressed && { opacity: 0.75 }]}>
    <Card style={styles.tile}>
      <View style={ui.between}><Icon name={icon} tint={tint} size={22} />{dot && <View style={styles.dot} />}</View>
      <Label style={styles.tileName}>{name}</Label>
      <Label variant="caption" tint={color.textMuted} numberOfLines={2} style={{ fontSize: 13, lineHeight: 18 }}>{text}</Label>
    </Card>
  </Pressable>;
}

export default function LiveScreen() {
  const pack = useFestival((state) => state.pack);
  const live = useLive((state) => state.data);
  const refreshing = useLive((state) => state.refreshing);
  const savedAt = useLive((state) => state.savedAt);
  const { zoneId, settings, newsSeenAt, offlineForced, networkDown } = useSession();
  const { festivalNow, realNow } = useClock();
  const vm = selectLiveTab({ pack, live, zoneId, favorites: settings.favorite_artist_ids, festivalNow, realNow, newsSeenAt });
  const stale = !offlineForced && !networkDown && savedAt && realNow - Date.parse(savedAt) > 20_000 ? localTime(savedAt) : null;
  const offer = vm.offer;
  return <Screen safeTop contentContainerStyle={{ gap: 28 }}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshLive} tintColor={color.accent} colors={[color.accent]} />}>
    <TopBar unread={vm.news.unread > 0} />
    <OfflineBanner />
    <Hero hero={vm.hero} />
    {vm.hero.kind !== 'before' && <NowPlaying stages={vm.stages} />}
    {offer && <Card tint={color.amber} style={styles.offer}>
      <Pressable style={[ui.row, { minHeight: 48, flex: 1, gap: 12 }]} accessibilityRole="button" onPress={() => openMenu(offer.vendor_id)}>
        <Icon name="zap" tint={color.amber} />
        <View style={{ flex: 1 }}>
          <Label variant="caption" tint={color.amber}>{offer.title}</Label>
          <Label variant="caption" tint={color.textMuted}>
            {offer.endsInMinutes} min left · {offer.queueMinutes ?? '?'} min queue
            {offer.walkingMinutes !== null && ` · ${offer.walkingMinutes} min walk`}{stale && ` · ${stale}`}
          </Label>
        </View><Icon name="arrow-up-right" size={18} tint={color.amber} />
      </Pressable>
    </Card>}
    <View style={styles.grid}>
      <Tile name="Food Court" icon="coffee" tint={color.accent} onPress={() => router.push('/food')}
        text={vm.food ? `${vm.food.name} · ${vm.food.minutes}m` : 'Browse stands'} />
      <Tile name="Transport" icon="truck" tint={color.cyan} onPress={() => router.push('/transport')}
        text={vm.transport ? `${vm.transport.routeName} · ${vm.transport.time}` : 'Departure times'} />
    </View>
    <View style={styles.grid}>
      <Tile name="News" icon="radio" tint={color.accent2} dot={vm.news.unread > 0} onPress={() => router.push('/news')}
        text={vm.news.latest?.title ?? 'Festival updates'} />
      <Tile name="Emergency" icon="plus-square" tint={color.crimson} onPress={() => router.push('/emergency')}
        text={vm.emergency ? `${vm.emergency.name} · ${vm.emergency.walkingMinutes}m` : 'First aid and safety'} />
    </View>
  </Screen>;
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  logotype: { fontFamily: 'Inter_700', fontSize: 17, letterSpacing: 1.5 },
  unread: { position: 'absolute', left: 36, top: 4, width: 9, height: 9, borderRadius: 5, backgroundColor: color.accent },
  hero: { minHeight: 300, justifyContent: 'space-between', gap: 22 },
  heroTitle: { fontFamily: 'Inter_700', fontSize: 52, lineHeight: 56, letterSpacing: -2, color: color.text },
  heroFoot: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  heroNumber: { fontFamily: 'Inter_700', fontSize: 44, lineHeight: 48, letterSpacing: -1.5, color: color.text, fontVariant: ['tabular-nums'] },
  heroUnit: { fontFamily: 'Inter_500', fontSize: 18, letterSpacing: 0 },
  h2: { fontSize: 20, lineHeight: 26 },
  stages: { flexDirection: 'row', paddingHorizontal: 0, paddingVertical: 18, gap: 0 },
  stage: { flex: 1, minWidth: 0, gap: 8, paddingHorizontal: 18 },
  stageDivider: { borderLeftWidth: 1, borderColor: color.hairline },
  artist: { fontFamily: 'Inter_600', fontSize: 16, lineHeight: 22 },
  progress: { backgroundColor: color.hairline, height: 4, borderRadius: 2, marginTop: 2 },
  progressFill: { height: 4, borderRadius: 2 },
  offer: { flexDirection: 'row', alignItems: 'center', borderColor: '#FFC26666', paddingVertical: 8 },
  grid: { flexDirection: 'row', gap: 14 },
  tile: { flex: 1, padding: 18, gap: 8, borderRadius: radius.md },
  tileName: { fontFamily: 'Inter_600', fontSize: 16, lineHeight: 22 },
  dot: { height: 9, width: 9, borderRadius: 5, backgroundColor: color.accent },
});
