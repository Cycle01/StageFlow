// Immersive section backgrounds: soft coloured light under a tiled film grain (docs/design/background-mockups.html).
//   velvet: Live, Line-up, News (plum with a pink spotlight)
//   haze:   Map, Queue report, Transport (sea-blue mist meeting pink neon)
//   bloom:  Food, Wallet (warm amber into pink)
//   pulse:  AI (violet and cyan, a slow "thinking" glow)
//   alert:  emergency mode everywhere (still, dark red)
// The glow drifts slowly. It is still on Android (the frosted-glass blur re-renders whenever its backdrop moves,
// which made mid-range phones like the S22 stutter) and when the user has Reduce Motion on.
import { memo, useEffect, useMemo } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

export type BackdropVariant = 'velvet' | 'haze' | 'bloom' | 'pulse' | 'alert';

export function backdropFor(path: string): BackdropVariant {
  if (path.startsWith('/ai')) return 'pulse';
  if (path.startsWith('/map') || path.startsWith('/queues') || path.startsWith('/transport') || path.startsWith('/emergency')) return 'haze';
  if (path.startsWith('/wallet') || path.startsWith('/food')) return 'bloom';
  return 'velvet';
}

type Blob = { color: string; opacity: number; x: number; y: number; r: number };
const PALETTES: Record<BackdropVariant, { base: [string, string]; blobs: Blob[] }> = {
  velvet: { base: ['#1A0A17', '#0B050B'], blobs: [
    { color: '#FF9ACB', opacity: 0.55, x: 0.82, y: 0.1, r: 0.62 },
    { color: '#B4669F', opacity: 0.5, x: 0.08, y: 0.48, r: 0.7 },
    { color: '#FF5FA8', opacity: 0.32, x: 0.7, y: 0.95, r: 0.75 },
  ] },
  haze: { base: ['#0D1218', '#120812'], blobs: [
    { color: '#8EDBF5', opacity: 0.32, x: 0.15, y: 0.06, r: 0.7 },
    { color: '#FF9ACB', opacity: 0.48, x: 0.95, y: 0.4, r: 0.66 },
    { color: '#1E3A48', opacity: 0.85, x: 0.3, y: 1, r: 0.85 },
  ] },
  bloom: { base: ['#1C0D14', '#100810'], blobs: [
    { color: '#FFC266', opacity: 0.38, x: 0.75, y: 0.12, r: 0.62 },
    { color: '#FF9ACB', opacity: 0.45, x: 0.25, y: 0.38, r: 0.68 },
    { color: '#FF7A72', opacity: 0.32, x: 0.2, y: 0.9, r: 0.7 },
  ] },
  pulse: { base: ['#120A1E', '#09060F'], blobs: [
    { color: '#9D7BFF', opacity: 0.5, x: 0.2, y: 0.12, r: 0.66 },
    { color: '#FF9ACB', opacity: 0.42, x: 0.92, y: 0.32, r: 0.6 },
    { color: '#7FE6D4', opacity: 0.26, x: 0.55, y: 0.98, r: 0.8 },
  ] },
  alert: { base: ['#1E0606', '#0A0303'], blobs: [
    { color: '#FF3B30', opacity: 0.32, x: 0.5, y: 0.0, r: 0.8 },
    { color: '#7A0F12', opacity: 0.6, x: 0.5, y: 1, r: 0.9 },
  ] },
};

const GRAIN = require('../../assets/grain.png');

function Glow({ blob, index, animate }: { blob: Blob; index: number; animate: boolean }) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (!animate) return;
    t.value = withRepeat(withTiming(1, { duration: 16_000 + index * 5_000, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [animate, index, t]);
  const style = useAnimatedStyle(() => {
    const dir = index % 2 ? -1 : 1;
    return { transform: [{ translateX: dir * (t.value - 0.5) * 60 }, { translateY: (t.value - 0.5) * 44 }, { scale: 1 + t.value * 0.12 }] };
  });
  const id = `glow${index}`;
  return <Animated.View style={[StyleSheet.absoluteFill, style]}>
    <Svg width="100%" height="100%">
      <Defs>
        <RadialGradient id={id} cx={`${blob.x * 100}%`} cy={`${blob.y * 100}%`} r={`${blob.r * 100}%`} gradientUnits="objectBoundingBox">
          <Stop offset="0" stopColor={blob.color} stopOpacity={blob.opacity} />
          <Stop offset="0.45" stopColor={blob.color} stopOpacity={blob.opacity * 0.35} />
          <Stop offset="1" stopColor={blob.color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  </Animated.View>;
}

export const Backdrop = memo(function Backdrop({ variant }: { variant: BackdropVariant }) {
  const reduced = useReducedMotion();
  const animate = Platform.OS !== 'android' && !reduced && variant !== 'alert';
  const palette = PALETTES[variant];
  const baseId = `base-${variant}`;
  const base = useMemo(() => <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
    <Defs>
      <RadialGradient id={baseId} cx="30%" cy="0%" r="120%">
        <Stop offset="0" stopColor={palette.base[0]} /><Stop offset="1" stopColor={palette.base[1]} />
      </RadialGradient>
    </Defs>
    <Rect width="100%" height="100%" fill={`url(#${baseId})`} />
  </Svg>, [baseId, palette]);
  return <View style={[StyleSheet.absoluteFill, styles.clip]} pointerEvents="none">
    {base}
    {palette.blobs.map((blob, index) => <Glow key={`${variant}${index}`} blob={blob} index={index} animate={animate} />)}
    <Image source={GRAIN} resizeMode="repeat" style={[StyleSheet.absoluteFill, styles.grain]} />
  </View>;
});

const styles = StyleSheet.create({
  clip: { overflow: 'hidden', backgroundColor: '#100810' },
  grain: { width: '100%', height: '100%', opacity: 0.55 },
});
