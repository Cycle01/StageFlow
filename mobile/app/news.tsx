import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState, type ReactElement } from 'react';
import { Image, Linking, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';
import { PHOTOS } from '../data/placePhotos';
import { BUS, CAMPING, FAQ, INFO_EDITION, INFO_SOURCES, INSTAGRAM_POSTS, INSTAGRAM_PROFILE } from '../data/festivalInfo';
import { Reveal } from '../components/ui/motion';
import { Action, Card, Chip, HScroll, Icon, Label, PageIntro, Pill, Screen, Springy, ui } from '../components/ui/primitives';
import { getNews } from '../services/api';
import { localTime } from '../services/clock';
import { openMenu } from '../services/navigation';
import { readCache, writeCache } from '../services/storage';
import { useFestival } from '../stores/festival';
import { useLive } from '../stores/live';
import { useSession } from '../stores/session';
import { color, radius } from '../theme/tokens';
import type { NewsItem, SocialPost } from '../types/api';

type Tab = 'all' | 'artists' | 'photos' | 'updates' | 'buses' | 'camping' | 'faq';
const TABS: { value: Tab; label: string }[] = [
  { value: 'all', label: 'All' }, { value: 'artists', label: '🎤 Artists' }, { value: 'photos', label: '📸 Photos' },
  { value: 'updates', label: '📣 Updates' }, { value: 'buses', label: '🚌 Bus program' }, { value: 'camping', label: '⛺ Camping' },
  { value: 'faq', label: '❓ FAQ' },
];

type Instagram = (typeof INSTAGRAM_POSTS)[number];
function InstagramCard({ post }: { post: Instagram }) {
  const artist = post.kind === 'artist_announcement';
  return <Card tint={artist ? color.accent : undefined} style={styles.social}>
    <Image source={post.image} style={[styles.photo, { aspectRatio: post.aspect }]} resizeMode="cover"
      accessibilityLabel={post.artist_name ? `${post.artist_name} announcement poster` : 'Festival poster'} />
    <View style={styles.socialBody}>
      <View style={ui.between}>
        <Pill tint={artist ? color.accent : color.cyan} icon="instagram">{artist ? 'Artist' : 'Instagram'}</Pill>
        <Label variant="caption" tint={color.textMuted}>{dayLabel(post.published_at)}</Label>
      </View>
      {post.artist_name && <Label variant="displayMd">{post.artist_name}</Label>}
      <Label variant="caption" tint={color.textMuted}>@nibiru.universe</Label>
      <Label>{post.caption}</Label>
      <Action title="Open on Instagram" icon="instagram" secondary onPress={() => void Linking.openURL(INSTAGRAM_PROFILE).catch(() => {})} />
    </View>
  </Card>;
}

function Source({ url }: { url: string }) {
  return <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(url).catch(() => {})} hitSlop={8}>
    <Label variant="caption" tint={color.accent}>Source: {url.replace(/^https:\/\//, '')} ↗</Label>
  </Pressable>;
}

function BusProgram() {
  return <>
    <Image source={PHOTOS.transport} style={styles.banner} resizeMode="cover" accessibilityLabel="Festival shuttle bus" />
    <Card tint={color.cyan}><Label variant="micro" tint={color.cyan}>{INFO_EDITION}</Label><Label>{BUS.intro}</Label></Card>
    {BUS.lines.map((line, i) => <Reveal key={line.name} index={i}><Card style={{ gap: 6 }}>
      <View style={[ui.row, { gap: 10 }]}><Icon name="truck" tint={color.cyan} /><Label variant="displayMd" style={{ flex: 1 }}>{line.name}</Label></View>
      <Label tint={color.textMuted}>{line.times}</Label>
    </Card></Reveal>)}
    <Label variant="displayLg">15 official stops</Label>
    <Card style={{ gap: 0, paddingVertical: 8 }}>
      {BUS.stops.map((stop, i) => <View key={stop} style={[styles.stop, i === BUS.stops.length - 1 && { borderBottomWidth: 0 }]}>
        <View style={styles.stopDot}><Label variant="caption" tint={color.onAccent} style={{ fontFamily: 'Inter_700', fontSize: 11 }}>{i + 1}</Label></View>
        <Label style={{ flex: 1 }}>{stop}</Label>
      </View>)}
    </Card>
    <Label variant="caption" tint={color.textMuted}>{BUS.note} Final stop: the festival bus station; return buses leave from the same place.</Label>
    <Source url={INFO_SOURCES.buses} />
  </>;
}

function Camping() {
  return <>
    <Image source={PHOTOS.camping} style={styles.banner} resizeMode="cover" accessibilityLabel="Festival camping" />
    <Card tint={color.mint}><Label variant="micro" tint={color.mint}>{INFO_EDITION}</Label><Label>{CAMPING.intro}</Label></Card>
    {CAMPING.options.map((item, i) => <Reveal key={item.name} index={i}><Card style={{ gap: 6 }}>
      <View style={ui.between}><Label variant="displayMd" style={{ flex: 1 }}>{item.name}</Label><Label variant="numberMd" tint={color.accent}>{item.price}</Label></View>
      <Label variant="caption" tint={color.textMuted}>{item.detail}</Label>
    </Card></Reveal>)}
    <Label variant="caption" tint={color.textMuted}>{CAMPING.soldOut} {CAMPING.note} Prices are for the 5 festival days.</Label>
    <Action title="Book camping" icon="external-link" onPress={() => void Linking.openURL(INFO_SOURCES.campingBooking).catch(() => {})} />
    <Source url={INFO_SOURCES.camping} />
  </>;
}

function FaqItem({ q, a, index }: { q: string; a: string; index: number }) {
  const [open, setOpen] = useState(index === 0);
  return <Animated.View layout={LinearTransition.duration(220)}>
    <Springy onPress={() => setOpen(!open)} scaleTo={0.98} accessibilityRole="button" accessibilityState={{ expanded: open }}>
      <Card style={[{ gap: 8 }, open && { borderColor: color.accent + '66' }]}>
        <View style={ui.between}>
          <Label variant="displayMd" style={{ flex: 1 }}>{q}</Label>
          <Icon name={open ? 'minus' : 'plus'} tint={color.accent} />
        </View>
        {open && <Animated.View entering={FadeIn.duration(200)}><Label tint={color.textMuted}>{a}</Label></Animated.View>}
      </Card>
    </Springy>
  </Animated.View>;
}

function Faq() {
  return <>
    <Label variant="micro" tint={color.textMuted}>{INFO_EDITION}</Label>
    {FAQ.map((item, i) => <FaqItem key={item.q} q={item.q} a={item.a} index={i} />)}
    <Source url={INFO_SOURCES.faq} />
  </>;
}

const SOURCE_LABEL: Record<SocialPost['source'], string> = {
  instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', website: 'Website', organizer: 'StageFlow',
};

function dayLabel(iso: string) {
  const date = new Date(iso);
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function SocialCard({ post }: { post: SocialPost }) {
  const artist = post.kind === 'artist_announcement';
  const open = () => { if (post.url) void Linking.openURL(post.url).catch(() => {}); };
  return <Card tint={artist ? color.accent : undefined} style={styles.social}>
    {post.image_url && <Pressable onPress={open} disabled={!post.url} accessibilityRole="imagebutton"
      accessibilityLabel={post.artist_name ? `${post.artist_name} announcement photo` : 'Festival photo'}>
      <Image source={{ uri: post.image_url }} style={styles.photo} resizeMode="cover" />
    </Pressable>}
    <View style={styles.socialBody}>
      <View style={ui.between}>
        <View style={[ui.row, { gap: 6, flexShrink: 1 }]}>
          <Pill tint={artist ? color.accent : color.cyan} icon={post.source === 'instagram' ? 'instagram' : 'globe'}>
            {artist ? 'Artist' : SOURCE_LABEL[post.source]}
          </Pill>
          {post.is_pinned && <Pill tint={color.amber}>Pinned</Pill>}
        </View>
        <Label variant="caption" tint={color.textMuted}>{dayLabel(post.published_at)}</Label>
      </View>
      {post.artist_name && <Label variant="displayMd">{post.artist_name}</Label>}
      <Label variant="caption" tint={color.textMuted}>@{post.account}</Label>
      {!!post.caption && <Label numberOfLines={6}>{post.caption}</Label>}
      {post.url && <Action title={`Open on ${SOURCE_LABEL[post.source]}`} secondary onPress={open} />}
    </View>
  </Card>;
}

function NewsCard({ item }: { item: NewsItem }) {
  return <Card tint={item.kind === 'flash_offer' ? color.amber : item.kind === 'safety' ? color.crimson : undefined}>
    <View style={ui.between}>
      <Pill tint={item.kind === 'flash_offer' ? color.amber : item.kind === 'safety' ? color.crimson : color.cyan}>{item.kind.replace('_', ' ')}</Pill>
      <Label variant="caption" tint={color.textMuted}>{localTime(item.created_at)}</Label>
    </View>
    <Label variant="displayMd">{item.title}</Label>
    {!!item.body && <Label tint={color.textMuted}>{item.body}</Label>}
    {item.vendor_id && <Action title="Open menu" secondary onPress={() => openMenu(item.vendor_id!)} />}
  </Card>;
}

export default function NewsScreen() {
  const fallback = useFestival((state) => state.pack.news);
  const live = useLive((state) => state.data);
  const { personaId, offlineForced, networkDown } = useSession();
  const [news, setNews] = useState<NewsItem[] | null>(null);
  const [social, setSocial] = useState<SocialPost[]>([]);
  const params = useLocalSearchParams<{ tab?: Tab }>();
  const [tab, setTab] = useState<Tab>(params.tab && TABS.some((t) => t.value === params.tab) ? params.tab : 'all');
  const offline = offlineForced || networkDown;

  useFocusEffect(useCallback(() => {
    let active = true;
    const seen = new Date().toISOString();
    useSession.setState({ newsSeenAt: seen });
    void writeCache('news_last_seen_at', seen);
    void readCache('social').then((cached) => { if (active && cached) setSocial((current) => current.length ? current : cached); });
    if (!offline) void getNews({ personaId }, []).then((result) => {
      if (!active) return;
      setNews(result.items);
      if (result.social) {
        setSocial(result.social);
        void writeCache('social', result.social);
      }
    }).catch(() => { /* Keep the copy from live state. */ });
    return () => { active = false; };
  }, [personaId, offline]));

  const items = (offline ? null : news) ?? (live.news.length ? live.news : fallback);
  const artists = social.filter((post) => post.kind === 'artist_announcement');
  const photos = social.filter((post) => post.kind !== 'artist_announcement');

  // "All" interleaves organizer updates and social posts by time; pinned posts stay on top.
  const merged: Array<{ key: string; at: string; pinned: boolean; node: ReactElement }> = [
    ...items.map((item) => ({ key: `n${item.id}`, at: item.created_at, pinned: false, node: <NewsCard item={item} /> })),
    ...INSTAGRAM_POSTS.map((post) => ({ key: `i${post.id}`, at: post.published_at, pinned: false, node: <InstagramCard post={post} /> })),
    ...social.map((post) => ({ key: `s${post.id}`, at: post.published_at, pinned: post.is_pinned, node: <SocialCard post={post} /> })),
  ].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.at.localeCompare(a.at));

  const igArtists = INSTAGRAM_POSTS.filter((post) => post.kind === 'artist_announcement');
  const list = tab === 'all' ? merged.map((row, i) => <Reveal key={row.key} index={i}>{row.node}</Reveal>)
    : tab === 'artists' ? [...igArtists.map((post) => <InstagramCard key={post.id} post={post} />), ...artists.map((post) => <SocialCard key={post.id} post={post} />)]
      : tab === 'photos' ? [...INSTAGRAM_POSTS.map((post) => <InstagramCard key={post.id} post={post} />), ...photos.map((post) => <SocialCard key={post.id} post={post} />)]
        : tab === 'buses' ? [<BusProgram key="bus" />] : tab === 'camping' ? [<Camping key="camp" />] : tab === 'faq' ? [<Faq key="faq" />]
          : items.map((item) => <NewsCard key={item.id} item={item} />);

  return <Screen>
    <PageIntro title="Festival news" icon="refresh-cw" iconLabel="Show the latest" onIconPress={() => setTab('all')}
      note="Organizer updates, NIBIRU posts, buses, camping and FAQ" />
    <HScroll style={styles.tabs} contentContainerStyle={styles.tabsContent}>
      {TABS.map((item) => <Chip key={item.value} title={item.label} selected={tab === item.value} onPress={() => setTab(item.value)} />)}
    </HScroll>
    {list.length ? list : <View style={styles.empty}>
      <Icon name="radio" size={28} tint={color.textMuted} />
      <Label tint={color.textMuted}>
        {tab === 'artists' ? 'No artist announcements yet.' : tab === 'photos' ? (offline ? 'Photos load when you are online.' : 'No posts yet.') : 'No festival updates yet.'}
      </Label>
    </View>}
  </Screen>;
}

const styles = StyleSheet.create({
  banner: { width: '100%', height: 190, borderRadius: radius.lg, borderWidth: 1, borderColor: color.hairline },
  social: { padding: 0, overflow: 'hidden' },
  tabs: { marginHorizontal: -24 },
  tabsContent: { paddingHorizontal: 24 },
  stop: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderColor: color.hairline },
  stopDot: { width: 24, height: 24, borderRadius: 12, backgroundColor: color.cyan, alignItems: 'center', justifyContent: 'center' },
  photo: { width: '100%', aspectRatio: 4 / 5, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, backgroundColor: color.surface },
  socialBody: { padding: 16, gap: 8 },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 40 },
});
