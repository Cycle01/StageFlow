// Crowd heatmap: the official NIBIRU map (venue only) with red heat where people gather, from the researched
// hotspots and live signals (services/crowdModel.ts). Pools breathe slowly, faster when packed; tap one for why.
import { memo, useEffect, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing, ZoomIn, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { heatTint, heatWord, type HeatPoint } from '../../services/crowdModel';
import { color, radius } from '../../theme/tokens';
import { Label, ui } from '../ui/primitives';

const IMAGE = require('../../assets/map/nibiru_official_2026.jpg');
const IW = 3840, IH = 2016;
const VENUE = { x: 1400, y: 360, w: 2300, h: 1620 };

function Pool({ spot, k, index }: { spot: HeatPoint; k: number; index: number }) {
  const reduced = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    t.value = withRepeat(withTiming(1, { duration: 3800 - spot.heat * 2000,
      easing: Platform.OS === 'web' ? Easing.linear : Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(t);
  }, [reduced, spot.heat, t]);
  const size = spot.spread * (0.55 + spot.heat * 0.75) * k;
  const tint = heatTint(spot.heat);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: 0.88 + t.value * 0.2 }], opacity: 0.75 + t.value * 0.25 }));
  const id = `heat-${spot.id}`;
  return <Animated.View pointerEvents="none" entering={ZoomIn.delay(120 + index * 60).duration(560)}
    style={[styles.pool, { width: size, height: size, left: (spot.px - VENUE.x) * k - size / 2, top: (spot.py - VENUE.y) * k - size / 2 }]}>
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={spot.heat > 0.6 ? '#FFE3C2' : tint} stopOpacity={0.35 + spot.heat * 0.5} />
            <Stop offset="0.25" stopColor={tint} stopOpacity={0.3 + spot.heat * 0.45} />
            <Stop offset="0.6" stopColor={tint} stopOpacity={0.12 + spot.heat * 0.2} />
            <Stop offset="1" stopColor={tint} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  </Animated.View>;
}

export const Heatmap = memo(function Heatmap({ spots, selected, onSelect }: {
  spots: HeatPoint[]; selected?: string | null; onSelect?: (id: string) => void;
}) {
  const [w, setW] = useState(0);
  const k = w / VENUE.w;
  // Cooler spots first, so the red ones glow on top.
  const ordered = [...spots].sort((a, b) => a.heat - b.heat);
  return <View style={styles.frame} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
    accessibilityLabel={`Crowd heatmap. ${[...spots].sort((a, b) => b.heat - a.heat).slice(0, 4).map((s) => `${s.name}: ${heatWord(s.heat)}`).join('. ')}`}>
    {w > 0 && <>
      <Image source={IMAGE} resizeMode="stretch" accessibilityIgnoresInvertColors
        style={[styles.map, { width: IW * k, height: IH * k, left: -VENUE.x * k, top: -VENUE.y * k }]} />
      {/* Darken the bright official map so the heat reads as light on a night-time venue. */}
      <View style={styles.dim} pointerEvents="none" />
      {ordered.map((spot, i) => <Pool key={spot.id} spot={spot} k={k} index={i} />)}
      {spots.map((spot) => {
        const on = selected === spot.id;
        return <Pressable key={spot.id} accessibilityRole="button" accessibilityLabel={`${spot.name}, ${heatWord(spot.heat)}`}
          onPress={() => onSelect?.(spot.id)} hitSlop={4}
          style={[styles.hit, { left: (spot.px - VENUE.x) * k - 20, top: (spot.py - VENUE.y) * k - 20 }]}>
          <View style={[styles.core, { backgroundColor: heatTint(spot.heat) }, on && styles.coreOn]} />
        </Pressable>;
      })}
    </>}
    <View style={[ui.row, styles.legend]} pointerEvents="none">
      {[0.3, 0.5, 0.7, 0.9].map((h) => <View key={h} style={[ui.row, { gap: 4 }]}>
        <View style={[styles.legendDot, { backgroundColor: heatTint(h) }]} />
        <Label variant="micro" tint={color.text} style={styles.legendText}>{heatWord(h)}</Label>
      </View>)}
    </View>
  </View>;
});

const styles = StyleSheet.create({
  frame: { width: '100%', aspectRatio: VENUE.w / VENUE.h, borderRadius: radius.lg, overflow: 'hidden',
    backgroundColor: '#0B0710', borderWidth: 1, borderColor: '#FFFFFF2E', borderTopColor: '#FFFFFF59' },
  map: { position: 'absolute', opacity: 0.85 },
  dim: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: '#0B0612BF' },
  pool: { position: 'absolute' },
  hit: { position: 'absolute', width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  core: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: '#FFFFFFCC' },
  coreOn: { width: 14, height: 14, borderRadius: 7, borderWidth: 2.5, borderColor: '#FFFFFF' },
  legend: { position: 'absolute', left: 8, bottom: 8, gap: 9, paddingHorizontal: 9, paddingVertical: 5,
    borderRadius: radius.pill, backgroundColor: '#0B0612CC' },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 9.5, letterSpacing: 0.6 },
});
