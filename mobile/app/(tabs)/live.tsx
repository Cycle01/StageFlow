import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Image, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { BUS, CAMPING, FAQ, INSTAGRAM_POSTS } from '../../data/festivalInfo';
import { crowdEstimate, FOOD_BRANDS, nearestStand, useCrowdQueue } from '../../services/foodDirectory';
import { ArtistArt } from '../../components/ui/ArtistArt';
import { OfflineBanner } from '../../components/ui/Header';
import { LiveDot, Meter, Reveal, Ticker, useCountUp } from '../../components/ui/motion';
import { PHOTOS, placePhoto } from '../../data/placePhotos';
import { Action, Card, Icon, Label, Pill, RoundButton, Screen, Springy, type IconName, ui } from '../../components/ui/primitives';
import { selectLiveTab } from '../../selectors/live';
import { localTime } from '../../services/clock';
import { openMap, openMenu } from '../../services/navigation';
import { mockMode } from '../../services/api';
import { previewSurge, refreshLive } from '../../services/sync';
import { useFestival } from '../../stores/festival';
import { useClock, useLive } from '../../stores/live';
import { useSession } from '../../stores/session';
import { color, radius } from '../../theme/tokens';

type LiveVM = ReturnType<typeof selectLiveTab>;
const showStage = (id: string) => openMap({ id, kind: 'zone' });

function TopBar({ unread }: { unread: boolean }) {
  return <View style={ui.between}>
    <Pressable accessibilityRole="button" accessibilityLabel="StageFlow"
      accessibilityHint={mockMode('liveState') ? 'Long press to toggle the demo surge' : undefined}
      onLongPress={previewSurge} style={styles.brand}>
      <Image source={PHOTOS.logo} style={styles.logo} accessibilityIgnoresInvertColors />
      <Label style={styles.logotype}>STAGEFLOW</Label>
    </Pressable>
    <View style={[ui.row, { gap: 10 }]}>
      <RoundButton icon="bell" label={unread ? 'Festival news, unread' : 'Festival news'} onPress={() => router.push('/news')} />
      {unread && <View style={styles.unread} pointerEvents="none" />}
      <RoundButton icon="settings" label="Settings" tint={color.textMuted} onPress={() => router.push('/settings')} />
    </View>
  </View>;
}

function Hero({ hero, artistId }: { hero: LiveVM['hero']; artistId: string | null }) {
  const minutes = useCountUp(hero.kind === 'performance' && !hero.live ? hero.minutes : 0);
  if (hero.kind !== 'performance') {
    const message = hero.kind === 'before' ? `Festival starts in ${hero.days} days`
      : hero.kind === 'played' ? 'Your favourites have played tonight' : 'Pick your favourite artists';
    return <View style={styles.heroPhotoCard}>
      <View style={styles.heroPhoto}>
        <Image source={PHOTOS.festivalCityNight} style={styles.fill} resizeMode="cover" accessibilityIgnoresInvertColors />
        <LinearGradient colors={['#110A1000', '#110A1000', '#110A10']} locations={[0, 0.6, 1]} style={styles.fill} pointerEvents="none" />
      </View>
      <View style={styles.heroPhotoBody}>
        <Label variant="micro" tint={color.accent2}>Tonight</Label>
        <Label style={[styles.heroTitle, styles.heroPhotoTitle]}>{message}</Label>
        <Action title="Open line-up" icon="grid" onPress={() => router.push('/lineup')} style={{ alignSelf: 'flex-start' }} />
      </View>
    </View>;
  }
  return <View style={styles.hero}>
    <View style={styles.heroArt}>
      {/* The venue photo of the stage they play on; the artist placeholder is for line-up cards only. */}
      <Image source={placePhoto(hero.stageName) ?? PHOTOS.festivalCityNight} style={styles.fill} resizeMode="cover" accessibilityIgnoresInvertColors />
      <LinearGradient colors={['#110A1000', '#110A10']} locations={[0.3, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <View style={styles.heroBadges}>
        {hero.live
          ? <View style={styles.liveTag}><LiveDot tint={color.onAccent} /><Label variant="micro" tint={color.onAccent}>Playing now</Label></View>
          : <View style={styles.tag}><Label variant="micro" tint={color.onAccent}>{hero.favorite ? 'Up next for you' : 'Next performance'}</Label></View>}
        {hero.favorite && <Pill tint={color.mint}>★ Favourite</Pill>}
      </View>
    </View>
    <View style={styles.heroBody}>
      <Label accessibilityRole="header" style={styles.heroTitle} numberOfLines={2}>{hero.artistName}</Label>
      <Label tint={color.textMuted}>{hero.stageName} · {hero.startsAt}–{hero.endsAt}</Label>
      <View style={styles.heroFoot}>
        <View>
          <Label variant="micro" tint={color.textMuted}>{hero.live ? 'Live until' : 'Starts in'}</Label>
          {hero.live
            ? <Label style={styles.heroNumber}>{hero.endsAt}</Label>
            : <Label style={styles.heroNumber}>{Math.round(minutes)}<Label style={styles.heroUnit} tint={color.textMuted}> MIN</Label></Label>}
        </View>
        <Action onPress={() => showStage(hero.stageId)}
          title={hero.walkingMinutes == null ? 'View on map' : `Route · ${hero.walkingMinutes} min`} icon="navigation" />
      </View>
    </View>
  </View>;
}

function NowPlaying({ stages, artistIdOf }: { stages: LiveVM['stages']; artistIdOf: (name?: string) => string | null }) {
  return <View style={{ gap: 12 }}>
    <View style={ui.between}>
      <Label accessibilityRole="header" variant="displayLg">Now playing</Label>
      <Pressable accessibilityRole="button" onPress={() => router.push('/lineup')} hitSlop={10} style={ui.row}>
        <Label variant="caption" tint={color.accent}>Full line-up</Label><Icon name="arrow-right" size={16} tint={color.accent} />
      </Pressable>
    </View>
    <View style={styles.stages}>
      {stages.map((stage, index) => {
        const id = artistIdOf(stage.current?.artistName);
        return <Reveal key={stage.stageZoneId} index={index} style={{ flex: 1 }}>
          <Pressable accessibilityRole="button"
            accessibilityLabel={`${stage.stageName}: ${stage.current?.artistName ?? 'between sets'}`}
            onPress={() => showStage(stage.stageZoneId)} style={({ pressed }) => [styles.stage, pressed && styles.pressed]}>
            <View style={styles.stageArt}>{placePhoto(stage.stageName)
              ? <Image source={placePhoto(stage.stageName)!} style={styles.fill} resizeMode="cover" />
              : id && stage.current && <ArtistArt id={id} name={stage.current.artistName} style={StyleSheet.absoluteFill} />}</View>
            <View style={styles.stageBody}>
              <Label variant="micro" tint={color.textMuted} numberOfLines={1} style={{ fontSize: 10 }}>{stage.stageName}</Label>
              <Label style={styles.artist} numberOfLines={2}>{stage.current?.artistName ?? 'Between sets'}{stage.current?.isFavorite ? ' ★' : ''}</Label>
              <Meter fraction={(stage.current?.progressPercent ?? 0) / 100} height={3} delay={index * 90}
                tint={index % 2 ? color.accent2 : color.accent} />
            </View>
          </Pressable>
        </Reveal>;
      })}
    </View>
  </View>;
}

function Tile({ name, text, icon, tint, onPress, dot, index }: {
  name: string; text: string; icon: IconName; tint: string; onPress: () => void; dot?: boolean; index: number;
}) {
  return <Reveal index={index} style={{ flex: 1 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${name}. ${text}`} onPress={onPress}
      style={({ pressed }) => [{ flex: 1 }, pressed && styles.pressed]}>
      <Card style={styles.tile} tint={tint}>
        <View style={ui.between}><Icon name={icon} tint={tint} size={20} />{dot ? <LiveDot tint={color.accent} /> : <Icon name="arrow-up-right" size={16} tint={color.textMuted} />}</View>
        <Label style={styles.tileName}>{name}</Label>
        <Label variant="caption" tint={color.textMuted} numberOfLines={2} style={{ fontSize: 13, lineHeight: 18 }}>{text}</Label>
      </Card>
    </Pressable>
  </Reveal>;
}

type FeedItem = { key: string; date: string; title: string; body: string; tab: string; icon: IconName; image?: { image: import('react-native').ImageSourcePropType } };

/** "Latest" feed under the Live tab: organizer news, NIBIRU posts and the practical guides, Load more for the rest. */
function LatestFeed({ news }: { news: { id: string | number; title: string; body?: string | null; created_at: string }[] }) {
  const [count, setCount] = useState(4);
  const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();
  const today = new Date().toISOString();
  const items: FeedItem[] = [
    ...news.map((item) => ({ key: `n${item.id}`, date: day(item.created_at), title: item.title, body: item.body ?? '', tab: 'updates', icon: 'radio' as IconName })),
    ...INSTAGRAM_POSTS.map((post) => ({ key: post.id, date: day(post.published_at), title: post.artist_name ?? 'From @nibiru.universe', body: post.caption, tab: 'photos', icon: 'instagram' as IconName, image: post })),
    { key: 'bus', date: day(today), title: 'Bus station map', body: `Check all ${BUS.stops.length} bus stops and plan your ride to and from the festival.`, tab: 'buses', icon: 'truck', image: { image: PHOTOS.transport } },
    { key: 'camp', date: day(today), title: 'Camping guide', body: `${CAMPING.options.length} ways to stay 200 m from the gates, from your own tent to a tiny house.`, tab: 'camping', icon: 'home', image: { image: PHOTOS.camping } },
    { key: 'faq', date: day(today), title: 'FAQ', body: `${FAQ.length} answers: age limit, tickets, cashless payments, what to bring.`, tab: 'faq', icon: 'help-circle' },
  ];
  return <View style={{ gap: 14 }}>
    <View style={ui.between}>
      <Label accessibilityRole="header" variant="displayLg">Latest</Label>
      <Pressable accessibilityRole="button" onPress={() => router.push('/news')} hitSlop={10} style={ui.row}>
        <Label variant="caption" tint={color.accent}>All news</Label><Icon name="arrow-right" size={16} tint={color.accent} />
      </Pressable>
    </View>
    {items.slice(0, count).map((item, index) => <Reveal key={item.key} index={index}>
      <Springy scaleTo={0.98} accessibilityRole="button" accessibilityLabel={`${item.title}. See more`}
        onPress={() => router.push({ pathname: '/news', params: { tab: item.tab } })} style={styles.feedItem}>
        {item.image && <Image source={item.image.image} style={styles.feedImage} resizeMode="cover" />}
        <View style={styles.feedBody}>
          <Label variant="micro" tint={color.accent}>{item.date}</Label>
          <Label style={styles.feedTitle} numberOfLines={2}>{item.title}</Label>
          {!!item.body && <Label tint={color.textMuted} numberOfLines={3}>{item.body}</Label>}
          <View style={[ui.row, { marginTop: 4 }]}><Label variant="micro" tint={color.text}>See more</Label><Icon name="arrow-right" size={15} tint={color.accent} /></View>
        </View>
      </Springy>
    </Reveal>)}
    {count < items.length && <Action title="Load more" onPress={() => setCount(count + 4)} />}
  </View>;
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
  const reports = useCrowdQueue((state) => state.reports);
  const remote = useCrowdQueue((state) => state.remote);
  // Food tile: the real stand with the shortest reported queue, else the nearest one with a menu.
  const foodPick = FOOD_BRANDS.filter((brand) => brand.category !== 'drinks')
    .map((brand) => ({ brand, queue: crowdEstimate(reports[brand.id], Date.now(), remote[brand.id]), stand: nearestStand(brand, pack, zoneId) }))
    .filter((row) => row.stand && (row.queue || row.brand.menu.length))
    .sort((a, b) => (a.queue?.minutes ?? 99) - (b.queue?.minutes ?? 99) || a.stand!.metres - b.stand!.metres)[0];
  const pendingReports = useCrowdQueue((state) => state.pending.length);
  const busiest = Object.entries(remote).sort((a, b) => b[1].minutes - a[1].minutes)[0];
  const busiestNow = busiest ? `${FOOD_BRANDS.find((brand) => brand.id === busiest[0])?.name ?? busiest[0]} · ${busiest[1].minutes} min` : null;
  const artistIdOf = (name?: string) => (name ? pack.artists.find((item) => item.name === name)?.id ?? null : null);
  const ticker = [
    vm.hero.kind === 'performance' ? `${vm.hero.live ? 'Now' : `In ${vm.hero.minutes} min`}: ${vm.hero.artistName} · ${vm.hero.stageName}` : null,
    vm.news.latest?.title ?? null,
    vm.transport ? `${vm.transport.routeName} · ${vm.transport.time}` : null,
    offer ? `${offer.title} · ${offer.endsInMinutes} min left` : null,
    foodPick?.queue ? `Shortest queue: ${foodPick.brand.name} · ${foodPick.queue.minutes} min` : null,
  ].filter((item): item is string => !!item);

  return <Screen safeTop contentContainerStyle={{ gap: 22 }}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshLive} tintColor={color.accent} colors={[color.accent]} />}>
    <TopBar unread={vm.news.unread > 0} />
    {ticker.length > 0 && <Ticker items={ticker} />}
    <OfflineBanner />
    <Reveal><Hero hero={vm.hero} artistId={vm.hero.kind === 'performance' ? artistIdOf(vm.hero.artistName) : null} /></Reveal>
    {vm.hero.kind !== 'before' && <NowPlaying stages={vm.stages} artistIdOf={artistIdOf} />}
    {offer && <Reveal index={2}><Card tint={color.amber} style={styles.offer}>
      <Pressable style={[ui.row, { minHeight: 48, flex: 1, gap: 12 }]} accessibilityRole="button" onPress={() => openMenu(offer.vendor_id)}>
        <Icon name="zap" tint={color.amber} />
        <View style={{ flex: 1 }}>
          <Label variant="caption" tint={color.amber} style={{ fontFamily: 'Inter_700' }}>{offer.title}</Label>
          <Label variant="caption" tint={color.textMuted}>
            {offer.endsInMinutes} min left · {offer.queueMinutes ?? '?'} min queue
            {offer.walkingMinutes !== null && ` · ${offer.walkingMinutes} min walk`}{stale && ` · ${stale}`}
          </Label>
        </View><Icon name="arrow-up-right" size={18} tint={color.amber} />
      </Pressable>
    </Card></Reveal>}
    <Reveal index={2}>
      <Pressable accessibilityRole="button" accessibilityLabel="Queue report. Tell everyone how long the line is"
        onPress={() => router.push('/queues')} style={({ pressed }) => [styles.queueCta, pressed && styles.pressed]}>
        <View style={styles.queueIcon}><Icon name="users" tint={color.onAccent} size={20} /></View>
        <View style={{ flex: 1 }}>
          <Label style={styles.tileName}>Queue report</Label>
          <Label variant="caption" tint={color.textMuted} numberOfLines={1}>
            {pendingReports ? `${pendingReports} waiting for signal` : busiestNow ? `Longest now: ${busiestNow}` : 'How long is the line? Two taps, everyone sees it'}
          </Label>
        </View>
        <Icon name="arrow-right" size={18} tint={color.accent} />
      </Pressable>
    </Reveal>
    <View style={styles.grid}>
      <Tile index={3} name="Line-up" icon="grid" tint={color.accent} onPress={() => router.push('/lineup')}
        text={`${pack.performances.length} sets · ${settings.favorite_artist_ids.length} saved`} />
      <Tile index={4} name="Transport" icon="truck" tint={color.cyan} onPress={() => router.push('/transport')}
        text={vm.transport ? `${vm.transport.routeName} · ${vm.transport.time}` : 'Departure times'} />
    </View>
    <View style={styles.grid}>
      <Tile index={5} name="Food Court" icon="coffee" tint={color.amber} onPress={() => router.push('/food')}
        text={foodPick ? `${foodPick.brand.name} · ${foodPick.queue ? `${foodPick.queue.minutes}m queue` : `${foodPick.stand!.minutes} min walk`}` : `${FOOD_BRANDS.length} stands`} />
      <Tile index={6} name="News" icon="radio" tint={color.accent2} dot={vm.news.unread > 0} onPress={() => router.push('/news')}
        text={vm.news.latest?.title ?? 'Festival updates'} />
    </View>
    <Reveal index={7}>
      <Pressable accessibilityRole="button" onPress={() => router.push('/emergency')} style={({ pressed }) => [styles.sos, pressed && styles.pressed]}>
        <Icon name="plus-square" tint={color.crimson} size={20} />
        <View style={{ flex: 1 }}>
          <Label style={styles.tileName}>Emergency</Label>
          <Label variant="caption" tint={color.textMuted}>{vm.emergency ? `${vm.emergency.name} · ${vm.emergency.walkingMinutes} min` : 'First aid and safety'}</Label>
        </View>
        <Icon name="arrow-right" size={18} tint={color.crimson} />
      </Pressable>
    </Reveal>
    <LatestFeed news={live.news.length ? live.news : pack.news} />
  </Screen>;
}

const styles = StyleSheet.create({
  queueCta: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: radius.lg, borderWidth: 1,
    borderColor: color.accent + '66', backgroundColor: color.accent + '14' },
  queueIcon: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: color.accent, alignItems: 'center', justifyContent: 'center' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  logotype: { fontFamily: 'Anton_400', fontSize: 22, letterSpacing: 1.2, color: color.text },
  unread: { position: 'absolute', left: 36, top: 4, width: 9, height: 9, borderRadius: 5, backgroundColor: color.accent },
  hero: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: color.surface, borderWidth: 1, borderColor: color.hairline },
  heroEmpty: { gap: 16, paddingTop: 24 },
  heroPhotoCard: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: '#110A10',
    borderWidth: 1, borderColor: color.accent + '55', boxShadow: `0 0 28px ${color.accent}33` },
  heroPhoto: { width: '100%', aspectRatio: 4 / 3 },
  heroPhotoBody: { paddingHorizontal: 20, paddingBottom: 20, marginTop: -28, gap: 12 },
  heroPhotoTitle: { fontSize: 40, lineHeight: 44 },
  logo: { width: 38, height: 38, borderRadius: 10 },
  // Photos fill their card edge to edge (absoluteFill alone leaves web images at their own size).
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  heroArt: { height: 190, justifyContent: 'flex-start' },
  heroBadges: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14 },
  tag: { backgroundColor: color.accent, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm },
  liveTag: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: color.accent, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm },
  heroBody: { paddingHorizontal: 18, paddingBottom: 18, marginTop: -44, gap: 6 },
  heroTitle: { fontFamily: 'Anton_400', fontSize: 54, lineHeight: 58, letterSpacing: 0.3, textTransform: 'uppercase', color: color.text },
  heroFoot: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, marginTop: 10 },
  heroNumber: { fontFamily: 'Anton_400', fontSize: 46, lineHeight: 52, color: color.accent, fontVariant: ['tabular-nums'] },
  heroUnit: { fontFamily: 'Inter_700', fontSize: 13, letterSpacing: 1 },
  stages: { flexDirection: 'row', gap: 8 },
  stage: { flex: 1, borderRadius: radius.md, overflow: 'hidden', backgroundColor: color.surface, borderWidth: 1, borderColor: color.hairline },
  stageArt: { height: 64, backgroundColor: color.surfaceRaised },
  stageBody: { padding: 10, gap: 6 },
  artist: { fontFamily: 'Inter_700', fontSize: 14, lineHeight: 18, color: color.text },
  pressed: { transform: [{ scale: 0.97 }], opacity: 0.9 },
  offer: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  grid: { flexDirection: 'row', gap: 12 },
  tile: { flex: 1, padding: 16, gap: 8, paddingTop: 18 },
  tileName: { fontFamily: 'Anton_400', fontSize: 19, lineHeight: 24, textTransform: 'uppercase', letterSpacing: 0.3, color: color.text },
  feedItem: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: color.surface, borderWidth: 1, borderColor: color.hairline },
  feedImage: { width: '100%', height: 250 },
  feedBody: { padding: 16, gap: 6 },
  feedTitle: { fontFamily: 'Anton_400', fontSize: 24, lineHeight: 30, textTransform: 'uppercase', color: color.text, letterSpacing: 0.3 },
  sos: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: radius.md, borderWidth: 1.5,
    borderColor: color.crimson + '88', backgroundColor: color.crimson + '14' },
});
