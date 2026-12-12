// Crowd heatmap: the official NIBIRU map (venue only) with glowing pools where people are right now.
// Heat comes from what the app already knows, no tracking: which stages have a set on, the live queue estimate at
// each food court, crowd queue reports at the real NIBIRU stands, and steady traffic at the gates and bus station.
// Pools breathe slowly; tap one to open that place on the map.
import { memo, useEffect, useMemo, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing, ZoomIn, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { crowdEstimate, FOOD_BRANDS, type CrowdReport, type RemoteEstimate } from '../../services/foodDirectory';
import { openMap } from '../../services/navigation';
import { gridToPx } from '../../services/offline/walkRoute';
import { color, radius } from '../../theme/tokens';
import type { Bootstrap, LiveState } from '../../types/api';
import { Label, ui } from '../ui/primitives';

const IMAGE = require('../../assets/map/nibiru_official_2026.jpg');
const IW = 3840, IH = 2016;
const VENUE = { x: 1400, y: 360, w: 2300, h: 1620 };

export type HeatSpot = { key: string; name: string; px: number; py: number; heat: number; target: { id: string; kind: 'zone' | 'official' } };

/** 0 calm … 1 packed, for every place the app can say something about. */
export function crowdHeat(pack: Bootstrap, live: LiveState, remote: Record<string, RemoteEstimate>,
  reports: Record<string, CrowdReport[] | undefined>, festivalNow: number): HeatSpot[] {
  const queues = new Map(live.vendors.map((item) => [item.vendor_id, item.estimated_minutes ?? 0]));
  const spots: HeatSpot[] = pack.zones.map((zone) => {
    let heat = 0.18;
    if (zone.kind === 'stage') {
      const set = pack.performances.find((p) => p.stage_zone_id === zone.id
        && Date.parse(p.starts_at) <= festivalNow && festivalNow < Date.parse(p.ends_at));
      heat = set ? (zone.sort_order === 1 ? 1 : 0.82) : 0.28;
    } else if (zone.kind === 'food_court') {
      const minutes = pack.vendors.filter((v) => v.zone_id === zone.id).map((v) => queues.get(v.id) ?? 0);
      const avg = minutes.length ? minutes.reduce((a, b) => a + b, 0) / minutes.length : 0;
      heat = Math.min(0.95, 0.25 + avg / 22);
    } else if (zone.kind === 'entrance') heat = 0.55;
    else if (zone.kind === 'transport') heat = 0.38;
    else if (zone.kind === 'hydration') heat = 0.42;
    const p = gridToPx(zone.x, zone.y);
    return { key: zone.id, name: zone.name, px: p.x, py: p.y, heat, target: { id: zone.id, kind: 'zone' } };
  });
  const now = Date.now();
  for (const brand of FOOD_BRANDS) {
    const queue = crowdEstimate(reports[brand.id], now, remote[brand.id]);
    if (!queue) continue;
    for (const pos of brand.positions) {
      spots.push({ key: pos.id, name: brand.name, px: pos.px, py: pos.py, heat: Math.min(1, 0.2 + queue.minutes / 25),
        target: { id: pos.id, kind: 'official' } });
    }
  }
  return spots;
}

/** Heat → colour: mint when calm, amber when busy, hot pink-red when packed. */
function heatColor(heat: number) {
  return heat > 0.75 ? '#FF4F7B' : heat > 0.5 ? color.amber : heat > 0.3 ? color.accent : color.mint;
}
export function heatLabel(heat: number) {
  return heat > 0.75 ? 'Packed' : heat > 0.5 ? 'Busy' : heat > 0.3 ? 'Lively' : 'Calm';
}

function Pool({ spot, k, index }: { spot: HeatSpot; k: number; index: number }) {
  const reduced = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    // Busier places breathe faster.
    t.value = withRepeat(withTiming(1, { duration: 3600 - spot.heat * 1800,
      easing: Platform.OS === 'web' ? Easing.linear : Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(t);
  }, [reduced, spot.heat, t]);
  const size = (spot.target.kind === 'zone' ? 320 + spot.heat * 640 : 200 + spot.heat * 260) * k;
  const tint = heatColor(spot.heat);
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: 0.86 + t.value * 0.22 }], opacity: 0.7 + t.value * 0.3,
  }));
  const id = `heat-${index}`;
  return <Animated.View pointerEvents="none" entering={ZoomIn.delay(150 + index * 70).duration(600).easing(Easing.out(Easing.back(1.4)))}
    style={[styles.pool, {
    width: size, height: size, left: (spot.px - VENUE.x) * k - size / 2, top: (spot.py - VENUE.y) * k - size / 2,
  }, style]}>
    <Svg width="100%" height="100%">
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={tint} stopOpacity={0.55 + spot.heat * 0.35} />
          <Stop offset="0.45" stopColor={tint} stopOpacity={0.28 + spot.heat * 0.2} />
          <Stop offset="1" stopColor={tint} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  </Animated.View>;
}

export const Heatmap = memo(function Heatmap({ spots }: { spots: HeatSpot[] }) {
  const [w, setW] = useState(0);
  const k = w / VENUE.w;
  const zones = useMemo(() => spots.filter((s) => s.target.kind === 'zone'), [spots]);
  return <View style={styles.frame} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
    accessibilityLabel={`Crowd heatmap. ${zones.map((s) => `${s.name}: ${heatLabel(s.heat)}`).join('. ')}`}>
    {w > 0 && <>
      <Image source={IMAGE} resizeMode="stretch" accessibilityIgnoresInvertColors
        style={[styles.map, { width: IW * k, height: IH * k, left: -VENUE.x * k, top: -VENUE.y * k }]} />
      {/* Darken the bright official map so the heat reads as light on a night-time venue. */}
      <View style={styles.dim} pointerEvents="none" />
      {spots.map((spot, i) => <Pool key={spot.key} spot={spot} k={k} index={i} />)}
      {zones.map((spot) => <Pressable key={spot.key} accessibilityRole="button" accessibilityLabel={`${spot.name}, ${heatLabel(spot.heat)}. Open on the map`}
        onPress={() => openMap(spot.target)} hitSlop={6}
        style={[styles.hit, { left: (spot.px - VENUE.x) * k - 22, top: (spot.py - VENUE.y) * k - 22 }]}>
        <View style={[styles.core, { backgroundColor: heatColor(spot.heat) }]} />
      </Pressable>)}
    </>}
    <View style={[ui.row, styles.legend]} pointerEvents="none">
      {[0.2, 0.4, 0.6, 0.9].map((h) => <View key={h} style={[ui.row, { gap: 4 }]}>
        <View style={[styles.legendDot, { backgroundColor: heatColor(h) }]} />
        <Label variant="micro" tint={color.text} style={styles.legendText}>{heatLabel(h)}</Label>
      </View>)}
    </View>
  </View>;
});

const styles = StyleSheet.create({
  frame: { width: '100%', aspectRatio: VENUE.w / VENUE.h, borderRadius: radius.lg, overflow: 'hidden',
    backgroundColor: '#0B0710', borderWidth: 1, borderColor: color.hairline, borderTopColor: '#FFEAF545' },
  map: { position: 'absolute', opacity: 0.85 },
  dim: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: '#0B0612B8' },
  pool: { position: 'absolute' },
  hit: { position: 'absolute', width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  core: { width: 9, height: 9, borderRadius: 5, borderWidth: 1.5, borderColor: '#FFFFFF' },
  legend: { position: 'absolute', left: 10, bottom: 8, gap: 10, paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: radius.pill, backgroundColor: '#0B0612CC' },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 10, letterSpacing: 0.8 },
});
