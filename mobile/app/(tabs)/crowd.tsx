// Crowd tab: where it is packed right now (heatmap) and how long the lines are (queue reporter).
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Heatmap, crowdHeat, heatLabel } from '../../components/crowd/Heatmap';
import { QueueReporter } from '../../components/crowd/QueueReporter';
import { LiveDot, Reveal } from '../../components/ui/motion';
import { Label, RoundButton, Screen, TitleBar, ui } from '../../components/ui/primitives';
import { LiquidGlass } from '../../components/ui/LiquidGlass';
import { useCrowdQueue } from '../../services/foodDirectory';
import { useFestival } from '../../stores/festival';
import { useClock, useLive } from '../../stores/live';
import { color } from '../../theme/tokens';

export default function CrowdScreen() {
  const pack = useFestival((state) => state.pack);
  const live = useLive((state) => state.data);
  const reports = useCrowdQueue((state) => state.reports);
  const remote = useCrowdQueue((state) => state.remote);
  const { festivalNow } = useClock();
  const spots = crowdHeat(pack, live, remote, reports, festivalNow);
  const places = spots.filter((s) => s.target.kind === 'zone');
  const busiest = [...places].sort((a, b) => b.heat - a.heat)[0];
  const calmest = [...places].filter((s) => s.heat < 0.45).sort((a, b) => a.heat - b.heat)[0];

  return <Screen safeTop contentContainerStyle={{ gap: 20 }}>
    <TitleBar title="Crowd" note="Live heatmap and queue reports"
      action={<RoundButton icon="map" label="Open the full map" onPress={() => router.navigate('/map')} />} />
    <Reveal><Heatmap spots={spots} /></Reveal>
    <Reveal index={1}><View style={styles.pair}>
      {busiest && <LiquidGlass style={styles.stat} tint="#FF4F7B" corner={8}>
        <View style={[ui.row, { gap: 6 }]}><LiveDot tint="#FF4F7B" /><Label variant="micro" tint="#FF8FAB">Busiest now</Label></View>
        <Label style={styles.place} numberOfLines={2}>{busiest.name}</Label>
        <Label variant="caption" tint={color.textMuted}>{heatLabel(busiest.heat)}</Label>
      </LiquidGlass>}
      {calmest && <LiquidGlass style={styles.stat} tint={color.mint} corner={8} delay={1500}>
        <Label variant="micro" tint={color.mint}>Room to breathe</Label>
        <Label style={styles.place} numberOfLines={2}>{calmest.name}</Label>
        <Label variant="caption" tint={color.textMuted}>{heatLabel(calmest.heat)}</Label>
      </LiquidGlass>}
    </View></Reveal>
    <Reveal index={2}><QueueReporter /></Reveal>
  </Screen>;
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', gap: 12 },
  stat: { flex: 1, gap: 6, padding: 16 },
  place: { fontFamily: 'Anton_400', fontSize: 18, lineHeight: 23, textTransform: 'uppercase', letterSpacing: 0.3, color: color.text },
});
