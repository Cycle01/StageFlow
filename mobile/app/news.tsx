import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Action, Card, Label, PageIntro, Pill, Screen, ui } from '../components/ui/primitives';
import { getNews } from '../services/api';
import { localTime } from '../services/clock';
import { openMenu } from '../services/navigation';
import { writeCache } from '../services/storage';
import { useFestival } from '../stores/festival';
import { useLive } from '../stores/live';
import { useSession } from '../stores/session';
import { color } from '../theme/tokens';
import type { NewsItem } from '../types/api';

export default function NewsScreen() {
  const fallback = useFestival((state) => state.pack.news);
  const live = useLive((state) => state.data);
  const { personaId, offlineForced, networkDown } = useSession();
  const [news, setNews] = useState<NewsItem[] | null>(null);
  const offline = offlineForced || networkDown;

  useFocusEffect(useCallback(() => {
    let active = true;
    const seen = new Date().toISOString();
    useSession.setState({ newsSeenAt: seen });
    void writeCache('news_last_seen_at', seen);
    if (!offline) void getNews({ personaId }, []).then((result) => {
      if (active) setNews(result.items);
    }).catch(() => { /* Keep the copy from live state. */ });
    return () => { active = false; };
  }, [personaId, offline]));

  const items = (offline ? null : news) ?? (live.news.length ? live.news : fallback);
  return <Screen>
    <PageIntro title="Festival news" icon="radio" />
    {!!items.length ? items.map((item) => <Card key={item.id}
      tint={item.kind === 'flash_offer' ? color.amber : item.kind === 'safety' ? color.plum : undefined}>
      <View style={ui.between}>
        <Pill tint={item.kind === 'flash_offer' ? color.amber : color.cyan}>{item.kind.replace('_', ' ')}</Pill>
        <Label variant="caption" tint={color.textMuted}>{localTime(item.created_at)}</Label>
      </View>
      <Label variant="displayMd">{item.title}</Label>
      <Label tint={color.textMuted}>{item.body}</Label>
      {item.vendor_id && <Action title="Open menu" secondary onPress={() => openMenu(item.vendor_id!)} />}
    </Card>) : <Label tint={color.textMuted}>No festival updates yet.</Label>}
  </Screen>;
}
