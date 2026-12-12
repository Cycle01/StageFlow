import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Image, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { BUS, CAMPING, FAQ, INSTAGRAM_POSTS } from '../../data/festivalInfo';
import { crowdEstimate, FOOD_BRANDS, nearestStand, useCrowdQueue } from '../../services/foodDirectory';
import { ArtistArt } from '../../components/ui/ArtistArt';
import { artistPhoto } from '../../data/artistProfiles';
import { HeroVideo } from '../../components/ui/HeroVideo';
import { LiquidGlass } from '../../components/ui/LiquidGlass';
import { Moments } from '../../components/ui/Moments';
import { OfflineBanner } from '../../components/ui/Header';
import { LiveDot, Meter, Reveal, Ticker } from '../../components/ui/motion';
import { PHOTOS, placePhoto } from '../../data/placePhotos';
import { Action, Icon, Label, RoundButton, Screen, Springy, type IconName, ui } from '../../components/ui/primitives';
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

/** Live header: a random 15 s aftermovie montage (the festival photo when offline). Before the festival it counts
 *  down; during it, it always reads "Your favourites have played tonight" (sets, queues and next acts live below). */
function Hero({ hero }: { hero: LiveVM['hero'] }) {
  const message = hero.kind === 'before' ? `Festival starts in ${hero.days} days` : 'Your favourites have played tonight';
  return <View style={styles.heroPhotoCard}>
    <View style={styles.heroPhoto}>
      <HeroVideo poster={PHOTOS.festivalCityNight} />
      <LinearGradient colors={['#110A1066', '#110A1000', '#110A1000', '#110A10']} locations={[0, 0.25, 0.55, 1]} style={styles.fill} pointerEvents="none" />
      <View style={styles.heroBadge} pointerEvents="none"><LiveDot tint={color.accent} /><Label variant="micro" tint={color.text}>Beach, Please! aftermovie</Label></View>
    </View>
    <View style={styles.heroPhotoBody}>
      <Label variant="micro" tint={color.accent2}>Tonight</Label>
      <Label accessibilityRole="header" style={[styles.heroTitle, styles.heroPhotoTitle]}>{message}</Label>
      <Action title="Open line-up" icon="grid" onPress={() => router.push('/lineup')} style={{ alignSelf: 'flex-start' }} />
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
            onPress={() => showStage(stage.stageZoneId)} style={({ pressed }) => [{ flex: 1 }, pressed && styles.pressed]}>
            <LiquidGlass style={styles.stage} corner={radius.md} glint={false} tint={index % 2 ? color.accent2 : color.accent}>
            <View style={styles.stageArt}>{id && stage.current && artistPhoto(id)
              ? <ArtistArt id={id} name={stage.current.artistName} style={StyleSheet.absoluteFill} />
              : placePhoto(stage.stageName) && <Image source={placePhoto(stage.stageName)!} style={styles.fill} resizeMode="cover" />}</View>
            <View style={styles.stageBody}>
              <Label variant="micro" tint={color.textMuted} numberOfLines={1} style={{ fontSize: 10 }}>{stage.stageName}</Label>
              <Label style={styles.artist} numberOfLines={2}>{stage.current?.artistName ?? 'Between sets'}{stage.current?.isFavorite ? ' ★' : ''}</Label>
              <Meter fraction={(stage.current?.progressPercent ?? 0) / 100} height={3} delay={index * 90}
                tint={index % 2 ? color.accent2 : color.accent} />
            </View>
            </LiquidGlass>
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
      <LiquidGlass style={styles.tile} tint={tint} delay={index * 900}>
        <View style={ui.between}><View style={[styles.tileIcon, { backgroundColor: tint + '2E', borderColor: tint + '66' }]}><Icon name={icon} tint={tint} size={18} /></View>
          {dot ? <LiveDot tint={color.accent} /> : <Icon name="arrow-up-right" size={16} tint="#FFFFFFB3" />}</View>
        <Label style={styles.tileName}>{name}</Label>
        <Label variant="caption" tint="#FFF4FACC" numberOfLines={2} style={{ fontSize: 13, lineHeight: 18 }}>{text}</Label>
      </LiquidGlass>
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
        onPress={() => router.push({ pathname: '/news', params: { tab: item.tab } })}>
        <LiquidGlass corner={radius.md} delay={index * 1300} style={styles.feedItem}>
        {item.image && <Image source={item.image.image} style={styles.feedImage} resizeMode="cover" />}
        <View style={styles.feedBody}>
          <Label variant="micro" tint={color.accent}>{item.date}</Label>
          <Label style={styles.feedTitle} numberOfLines={2}>{item.title}</Label>
          {!!item.body && <Label tint={color.textMuted} numberOfLines={3}>{item.body}</Label>}
          <View style={[ui.row, { marginTop: 4 }]}><Label variant="micro" tint={color.text}>See more</Label><Icon name="arrow-right" size={15} tint={color.accent} /></View>
        </View>
        </LiquidGlass>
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
    <Reveal><Hero hero={vm.hero} /></Reveal>
    {vm.hero.kind !== 'before' && <NowPlaying stages={vm.stages} artistIdOf={artistIdOf} />}
    {offer && <Reveal index={2}><LiquidGlass tint={color.amber} style={styles.offer} corner={radius.md}>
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
    </LiquidGlass></Reveal>}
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
      <Pressable accessibilityRole="button" onPress={() => router.push('/emergency')} style={({ pressed }) => [pressed && styles.pressed]}>
        <LiquidGlass tint={color.crimson} corner={radius.md} glint={false} style={styles.sos}>
        <Icon name="plus-square" tint={color.crimson} size={20} />
        <View style={{ flex: 1 }}>
          <Label style={styles.tileName}>Emergency</Label>
          <Label variant="caption" tint={color.textMuted}>{vm.emergency ? `${vm.emergency.name} · ${vm.emergency.walkingMinutes} min` : 'First aid and safety'}</Label>
        </View>
        <Icon name="arrow-right" size={18} tint={color.crimson} />
        </LiquidGlass>
      </Pressable>
    </Reveal>
    <Reveal index={8}><View style={{ gap: 12 }}>
      <Label accessibilityRole="header" variant="displayLg">Festival moments</Label>
      <Moments />
    </View></Reveal>
    <LatestFeed news={live.news.length ? live.news : pack.news} />
  </Screen>;
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  logotype: { fontFamily: 'Anton_400', fontSize: 22, letterSpacing: 1.2, color: color.text },
  unread: { position: 'absolute', left: 36, top: 4, width: 9, height: 9, borderRadius: 5, backgroundColor: color.accent },
  heroEmpty: { gap: 16, paddingTop: 24 },
  heroPhotoCard: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: '#110A10',
    borderWidth: 1, borderColor: '#FFFFFF33', borderTopColor: '#FFFFFF73', boxShadow: `0px 14px 40px #00000080, 0 0 32px ${color.accent}40` },
  heroPhoto: { width: '100%', aspectRatio: 4 / 3, backgroundColor: '#110A10' },
  heroBadge: { position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: '#0B061299', borderWidth: 1, borderColor: '#FFFFFF22' },
  heroPhotoBody: { paddingHorizontal: 20, paddingBottom: 20, marginTop: -28, gap: 12 },
  heroPhotoTitle: { fontSize: 40, lineHeight: 44 },
  logo: { width: 38, height: 38, borderRadius: 10 },
  // Photos fill their card edge to edge (absoluteFill alone leaves web images at their own size).
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  heroTitle: { fontFamily: 'Anton_400', fontSize: 54, lineHeight: 58, letterSpacing: 0.3, textTransform: 'uppercase', color: color.text },
  stages: { flexDirection: 'row', gap: 8 },
  stage: { flex: 1 },
  stageArt: { height: 86, backgroundColor: '#FFFFFF10' },
  stageBody: { padding: 10, gap: 6 },
  artist: { fontFamily: 'Inter_700', fontSize: 14, lineHeight: 18, color: color.text },
  pressed: { transform: [{ scale: 0.97 }], opacity: 0.9 },
  offer: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  grid: { flexDirection: 'row', gap: 12 },
  tile: { flex: 1, padding: 16, gap: 8, paddingTop: 16 },
  tileIcon: { width: 34, height: 34, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  tileName: { fontFamily: 'Anton_400', fontSize: 19, lineHeight: 24, textTransform: 'uppercase', letterSpacing: 0.3, color: color.text },
  feedItem: {},
  feedImage: { width: '100%', height: 250 },
  feedBody: { padding: 16, gap: 6 },
  feedTitle: { fontFamily: 'Anton_400', fontSize: 24, lineHeight: 30, textTransform: 'uppercase', color: color.text, letterSpacing: 0.3 },
  sos: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderColor: color.crimson + '77' },
});
