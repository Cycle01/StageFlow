import { useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactElement } from 'react';
import { Image, Linking, Pressable, StyleSheet, View } from 'react-native';
import { Action, Card, Icon, Label, PageIntro, Pill, Screen, Segments, ui } from '../components/ui/primitives';
import { getNews } from '../services/api';
import { localTime } from '../services/clock';
import { openMenu } from '../services/navigation';
import { readCache, writeCache } from '../services/storage';
import { useFestival } from '../stores/festival';
import { useLive } from '../stores/live';
import { useSession } from '../stores/session';
import { color, radius } from '../theme/tokens';
import type { NewsItem, SocialPost } from '../types/api';

type Tab = 'all' | 'artists' | 'photos' | 'updates';
const TABS = [
  { value: 'all', label: 'All' },
  { value: 'artists', label: 'Artists' },
  { value: 'photos', label: 'Photos' },
  { value: 'updates', label: 'Updates' },
] as const;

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
  const [tab, setTab] = useState<Tab>('all');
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
    ...social.map((post) => ({ key: `s${post.id}`, at: post.published_at, pinned: post.is_pinned, node: <SocialCard post={post} /> })),
  ].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.at.localeCompare(a.at));

  const list = tab === 'all' ? merged.map((row) => <View key={row.key}>{row.node}</View>)
    : tab === 'artists' ? artists.map((post) => <SocialCard key={post.id} post={post} />)
      : tab === 'photos' ? photos.map((post) => <SocialCard key={post.id} post={post} />)
        : items.map((item) => <NewsCard key={item.id} item={item} />);

  return <Screen>
    <PageIntro title="Festival news" icon="radio" note="Organizer updates and posts from NIBIRU and Beach, Please!" />
    <Segments options={TABS} value={tab} onChange={setTab} />
    {list.length ? list : <View style={styles.empty}>
      <Icon name="radio" size={28} tint={color.textMuted} />
      <Label tint={color.textMuted}>
        {tab === 'artists' ? 'No artist announcements yet.' : tab === 'photos' ? (offline ? 'Photos load when you are online.' : 'No posts yet.') : 'No festival updates yet.'}
      </Label>
    </View>}
  </Screen>;
}

const styles = StyleSheet.create({
  social: { padding: 0, overflow: 'hidden' },
  photo: { width: '100%', aspectRatio: 4 / 5, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, backgroundColor: color.surface },
  socialBody: { padding: 16, gap: 8 },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 40 },
});
