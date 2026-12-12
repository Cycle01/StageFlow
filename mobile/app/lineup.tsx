import * as Haptics from 'expo-haptics';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ArtistArt } from '../components/ui/ArtistArt';
import { LiveDot, Reveal } from '../components/ui/motion';
import { Chip, HScroll, Icon, Label, Screen, ui } from '../components/ui/primitives';
import { localTime } from '../services/clock';
import { openMap } from '../services/navigation';
import { writeCache } from '../services/storage';
import { useFestival } from '../stores/festival';
import { useClock } from '../stores/live';
import { useSession } from '../stores/session';
import { color, radius } from '../theme/tokens';

function toggleFavorite(artistId: string) {
  const settings = useSession.getState().settings;
  const has = settings.favorite_artist_ids.includes(artistId);
  const updated = { ...settings, favorite_artist_ids: has ? settings.favorite_artist_ids.filter((id) => id !== artistId) : [...settings.favorite_artist_ids, artistId] };
  useSession.setState({ settings: updated });
  void writeCache('settings', updated);
  void Haptics.selectionAsync().catch(() => {});
}

export default function LineupScreen() {
  const pack = useFestival((state) => state.pack);
  const favorites = useSession((state) => state.settings.favorite_artist_ids);
  const { festivalNow } = useClock();
  // Measured, not derived from the window: the phone column, padding and web zoom all change the real width.
  const [gridWidth, setGridWidth] = useState(0);
  const [filter, setFilter] = useState<string>('all');
  const stages = pack.zones.filter((zone) => zone.kind === 'stage');

  const sets = useMemo(() => pack.performances.map((set) => {
    const artist = pack.artists.find((item) => item.id === set.artist_id);
    const stage = pack.zones.find((zone) => zone.id === set.stage_zone_id);
    const start = Date.parse(set.starts_at), end = Date.parse(set.ends_at);
    return {
      ...set, name: artist?.name ?? set.artist_id, genre: artist?.genre ?? '', stageName: stage?.name ?? '',
      time: `${localTime(set.starts_at)}–${localTime(set.ends_at)}`,
      live: start <= festivalNow && festivalNow < end, done: end <= festivalNow,
    };
  }).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)), [pack, festivalNow]);

  const shown = sets.filter((set) => filter === 'all' || (filter === 'mine' ? favorites.includes(set.artist_id) : set.stage_zone_id === filter));
  const cardWidth = gridWidth ? Math.floor((gridWidth - 12) / 2) : 0;

  return <Screen contentContainerStyle={{ gap: 16 }}>
    <View style={{ gap: 4 }}>
      <Label variant="displayXl" accessibilityRole="header">Line-up</Label>
      <Label variant="caption" tint={color.textMuted}>{pack.festival.name} · {sets.length} sets · tap a set for its stage</Label>
    </View>
    <HScroll style={styles.chipRow} contentContainerStyle={styles.chips}>
      <Chip title="All" selected={filter === 'all'} onPress={() => setFilter('all')} />
      {stages.map((stage) => <Chip key={stage.id} title={stage.name} selected={filter === stage.id} onPress={() => setFilter(stage.id)} />)}
      <Chip title={`★ Mine (${favorites.length})`} selected={filter === 'mine'} onPress={() => setFilter('mine')} />
    </HScroll>
    {!shown.length && <Label tint={color.textMuted}>No sets here yet. Tap ☆ on an artist to save it.</Label>}
    <View style={styles.grid} onLayout={(event) => setGridWidth(event.nativeEvent.layout.width)}>
      {cardWidth > 0 && shown.map((set, index) => {
        const fav = favorites.includes(set.artist_id);
        return <Reveal key={set.id} index={index} style={{ width: cardWidth }}>
          <View style={[styles.card, { height: cardWidth * 1.22 }, set.done && styles.done]}>
            <ArtistArt id={set.artist_id} name={set.name} style={StyleSheet.absoluteFill} />
            <LinearGradient colors={['#110A1000', '#110A10F2']} locations={[0.35, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
            <Pressable accessibilityRole="button" accessibilityLabel={`${set.name}, ${set.time}, ${set.stageName}. Show stage on map`}
              onPress={() => openMap({ kind: 'zone', id: set.stage_zone_id })}
              style={({ pressed }) => [StyleSheet.absoluteFill, pressed && styles.pressedWash]} />
            {set.live && <View style={styles.live} pointerEvents="none"><LiveDot tint={color.onAccent} /><Label variant="micro" tint={color.onAccent} style={styles.liveText}>Live</Label></View>}
            <Pressable accessibilityRole="button" accessibilityLabel={fav ? `Remove ${set.name} from favourites` : `Save ${set.name} as favourite`}
              hitSlop={8} onPress={() => toggleFavorite(set.artist_id)} style={[styles.fav, fav && styles.favOn]}>
              <Label style={[styles.favGlyph, { color: fav ? color.onAccent : color.text }]}>{fav ? '★' : '☆'}</Label>
            </Pressable>
            <View style={styles.meta} pointerEvents="none">
              <Label style={styles.name} numberOfLines={2}>{set.name}</Label>
              <View style={ui.row}>
                <Icon name="clock" size={12} tint={color.accent2} />
                <Label variant="caption" tint="#FFF4FAD9" style={styles.small} numberOfLines={1}>{set.time} · {set.stageName}</Label>
              </View>
            </View>
          </View>
        </Reveal>;
      })}
    </View>
    <Label variant="caption" tint={color.textMuted} style={{ fontSize: 12 }}>
      Artwork is generated. Real artist photos will come from the organizer once the rights are cleared.
    </Label>
  </Screen>;
}

const styles = StyleSheet.create({
  chipRow: { marginHorizontal: -24 },
  chips: { gap: 8, paddingHorizontal: 24 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { borderRadius: radius.md, overflow: 'hidden', justifyContent: 'flex-end', borderWidth: 1, borderColor: color.hairline },
  done: { opacity: 0.55 },
  pressedWash: { backgroundColor: '#FF9ACB22' },
  meta: { padding: 10, gap: 4 },
  name: { fontFamily: 'Anton_400', fontSize: 21, lineHeight: 25, textTransform: 'uppercase', color: color.text, letterSpacing: 0.3 },
  small: { fontSize: 12, lineHeight: 16, flex: 1 },
  live: { position: 'absolute', top: 8, left: 8, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: color.accent,
    paddingHorizontal: 7, paddingVertical: 3, borderRadius: radius.sm },
  liveText: { fontSize: 10, letterSpacing: 1 },
  fav: { position: 'absolute', top: 6, right: 6, width: 32, height: 32, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#110A10B3', borderWidth: 1, borderColor: color.hairline },
  favOn: { backgroundColor: color.accent, borderColor: color.accent },
  favGlyph: { fontSize: 17, lineHeight: 20 },
});
