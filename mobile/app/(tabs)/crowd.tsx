// Crowd tab: where it is packed right now (heatmap from researched hotspots + live signals) and how long the
// lines are (queue reporter).
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { Heatmap } from '../../components/crowd/Heatmap';
import { QueueReporter } from '../../components/crowd/QueueReporter';
import { LiveDot, Meter, Reveal } from '../../components/ui/motion';
import { Chip, HScroll, Label, Pill, RoundButton, Screen, TitleBar, ui } from '../../components/ui/primitives';
import { LiquidGlass } from '../../components/ui/LiquidGlass';
import { EVIDENCE_LABEL, RESEARCH_SOURCE } from '../../data/crowdResearch';
import { atHour, crowdModel, festivalMode, heatTint, heatWord } from '../../services/crowdModel';
import { useMapUi } from '../../stores/mapUi';
import { useCrowdQueue } from '../../services/foodDirectory';
import { useFestival } from '../../stores/festival';
import { useClock } from '../../stores/live';
import { color } from '../../theme/tokens';

const HOURS: { label: string; value: number | null }[] = [
  { label: 'Now', value: null }, { label: '18:00', value: 18 }, { label: '21:00', value: 21 }, { label: '00:00', value: 0 }, { label: '03:00', value: 3 },
];

export default function CrowdScreen() {
  const pack = useFestival((state) => state.pack);
  const reports = useCrowdQueue((state) => state.reports);
  const remote = useCrowdQueue((state) => state.remote);
  const { festivalNow } = useClock();
  const heatHour = useMapUi((state) => state.heatHour);
  const setUi = useMapUi((state) => state.set);
  const spots = crowdModel(pack, atHour(festivalNow, heatHour), reports, remote);
  const ranked = [...spots].sort((a, b) => b.heat - a.heat);
  const hottest = ranked[0];
  const calmest = [...spots].filter((s) => s.id !== 'parking_exit').sort((a, b) => a.heat - b.heat)[0];
  const [picked, setPicked] = useState<string | null>(null);
  const detail = spots.find((s) => s.id === picked) ?? null;
  const mode = festivalMode(pack, festivalNow);

  return <Screen safeTop contentContainerStyle={{ gap: 20 }}>
    <TitleBar title="Crowd" note={mode === 'festival' ? 'Live heat · Beach, Please! crowd levels' : 'Live heat · regular NIBIRU night'}
      action={<RoundButton icon="map" label="Open the heat map" onPress={() => { setUi({ showHeat: true, viewMode: '2d' }); router.navigate('/map'); }} />} />
    <HScroll style={styles.hours} contentContainerStyle={styles.hoursContent}>
      {HOURS.map((h) => <Chip key={String(h.value)} title={h.label} icon={h.value == null ? 'radio' : 'clock'} selected={heatHour === h.value}
        onPress={() => setUi({ heatHour: h.value })} />)}
    </HScroll>
    <Reveal><Heatmap spots={spots} selected={picked} onSelect={(id) => setPicked(picked === id ? null : id)} /></Reveal>
    {detail && <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(150)} layout={LinearTransition}>
      <LiquidGlass tint={heatTint(detail.heat)} corner={8} style={styles.detail} glint={false}>
        <View style={ui.between}>
          <Label style={styles.place} numberOfLines={2}>{detail.name}</Label>
          <Pill tint={heatTint(detail.heat)}>{heatWord(detail.heat)}</Pill>
        </View>
        <Meter fraction={detail.heat} tint={heatTint(detail.heat)} height={5} />
        {detail.reasons.map((reason) => <Label key={reason} variant="caption" tint={color.text}>• {reason}</Label>)}
        <Label variant="caption" tint="#FFF4FACC">{detail.note}</Label>
        <Label variant="caption" tint={color.textMuted}>Usually busiest: {detail.peak}</Label>
        <View style={ui.wrap}>{detail.evidence.map((e) => <Pill key={e}>{EVIDENCE_LABEL[e]}</Pill>)}</View>
      </LiquidGlass>
    </Animated.View>}
    <Reveal index={1}><View style={styles.pair}>
      {hottest && <LiquidGlass style={styles.stat} tint={heatTint(hottest.heat)} corner={8}>
        <View style={[ui.row, { gap: 6 }]}><LiveDot tint="#FF4D3D" /><Label variant="micro" tint="#FF8F7F">Busiest now</Label></View>
        <Label style={styles.place} numberOfLines={2}>{hottest.name}</Label>
        <Label variant="caption" tint={color.textMuted}>{heatWord(hottest.heat)}</Label>
      </LiquidGlass>}
      {calmest && <LiquidGlass style={styles.stat} tint={color.mint} corner={8} delay={1500}>
        <Label variant="micro" tint={color.mint}>Room to breathe</Label>
        <Label style={styles.place} numberOfLines={2}>{calmest.name}</Label>
        <Label variant="caption" tint={color.textMuted}>{heatWord(calmest.heat)}</Label>
      </LiquidGlass>}
    </View></Reveal>
    <Label variant="caption" tint={color.textMuted} style={{ fontSize: 12 }}>
      Heat is estimated from where crowds gathered in 2026 ({RESEARCH_SOURCE.toLowerCase()}), the time of night, live sets
      and your queue reports. Tap a spot to see why.
    </Label>
    <Reveal index={2}><QueueReporter /></Reveal>
  </Screen>;
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', gap: 12 },
  hours: { marginHorizontal: -24, marginTop: -8 },
  hoursContent: { paddingHorizontal: 24 },
  stat: { flex: 1, gap: 6, padding: 16 },
  detail: { padding: 16, gap: 8 },
  place: { flex: 1, fontFamily: 'Anton_400', fontSize: 18, lineHeight: 23, textTransform: 'uppercase', letterSpacing: 0.3, color: color.text },
});
