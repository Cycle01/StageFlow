// Liquid section backgrounds: a deep tinted base with soft pools of stage light that drift on slow,
// seamless orbits and slowly breathe, plus a faint diagonal sheen that sweeps across like light on glass.
// No grain, no textures: only smooth gradients, so cards above (translucent glass) stay calm and legible.
//   velvet: Live, Line-up, News (plum with a pink stage light)
//   tide:   Map (calm night sea: deep blues and a little teal, slow, no neon, no sheen)
//   haze:   Crowd, Transport (sea-blue mist meeting pink neon)
//   bloom:  Food, Wallet (warm amber into pink)
//   pulse:  AI (violet, pink and mint, a slow "thinking" glow)
//   alert:  emergency mode everywhere (dark red, barely moving)
// Each light is its own layer, rasterised once and moved with transform/opacity on the UI thread
// (Reanimated), so the phone only moves textures. Loops are linear 0→1 and positions come from sin/cos,
// so there is no turnaround jerk at the ends. Still with Reduce Motion.
import { memo, useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

export type BackdropVariant = 'velvet' | 'haze' | 'tide' | 'bloom' | 'pulse' | 'alert';

export function backdropFor(path: string): BackdropVariant {
  if (path.startsWith('/ai')) return 'pulse';
  if (path.startsWith('/map')) return 'tide';
  if (path.startsWith('/queues') || path.startsWith('/crowd') || path.startsWith('/transport') || path.startsWith('/emergency')) return 'haze';
  if (path.startsWith('/wallet') || path.startsWith('/food')) return 'bloom';
  return 'velvet';
}

/** One pool of light: centre (fraction of the screen), size (fraction of the long side), orbit radius and speed. */
type Light = { color: string; opacity: number; x: number; y: number; size: number; orbit: number; period: number; phase: number };
type Palette = { top: string; bottom: string; lights: Light[] };

const PALETTES: Record<BackdropVariant, Palette> = {
  velvet: { top: '#1A0C17', bottom: '#0C060B', lights: [
    { color: '#FF7EB6', opacity: 0.55, x: 0.85, y: 0.08, size: 0.95, orbit: 0.08, period: 26_000, phase: 0 },
    { color: '#9A4DBF', opacity: 0.5, x: 0.08, y: 0.45, size: 1.05, orbit: 0.1, period: 34_000, phase: 0.35 },
    { color: '#FF5FA8', opacity: 0.32, x: 0.7, y: 0.95, size: 1.1, orbit: 0.09, period: 41_000, phase: 0.7 },
  ] },
  haze: { top: '#0B1418', bottom: '#080A0D', lights: [
    { color: '#5FC8EB', opacity: 0.42, x: 0.12, y: 0.06, size: 1.0, orbit: 0.08, period: 29_000, phase: 0.1 },
    { color: '#FF8AC2', opacity: 0.4, x: 0.95, y: 0.45, size: 0.9, orbit: 0.1, period: 37_000, phase: 0.5 },
    { color: '#2E7F8F', opacity: 0.55, x: 0.3, y: 1.0, size: 1.15, orbit: 0.07, period: 44_000, phase: 0.8 },
  ] },
  tide: { top: '#08111A', bottom: '#05080D', lights: [
    { color: '#2F6F9A', opacity: 0.32, x: 0.15, y: 0.1, size: 1.1, orbit: 0.05, period: 48_000, phase: 0.1 },
    { color: '#2A8C8C', opacity: 0.22, x: 0.9, y: 0.55, size: 1.0, orbit: 0.05, period: 60_000, phase: 0.5 },
    { color: '#1D3E66', opacity: 0.4, x: 0.35, y: 1.0, size: 1.2, orbit: 0.04, period: 72_000, phase: 0.8 },
  ] },
  bloom: { top: '#1A100B', bottom: '#0D0807', lights: [
    { color: '#FFB347', opacity: 0.45, x: 0.8, y: 0.1, size: 0.95, orbit: 0.08, period: 27_000, phase: 0.2 },
    { color: '#FF7EB6', opacity: 0.42, x: 0.15, y: 0.42, size: 1.0, orbit: 0.1, period: 35_000, phase: 0.6 },
    { color: '#FF6A5E', opacity: 0.3, x: 0.3, y: 0.95, size: 1.05, orbit: 0.09, period: 42_000, phase: 0.9 },
  ] },
  pulse: { top: '#120C1E', bottom: '#09070F', lights: [
    { color: '#8C6BFF', opacity: 0.55, x: 0.18, y: 0.1, size: 1.0, orbit: 0.09, period: 24_000, phase: 0 },
    { color: '#FF8AC2', opacity: 0.42, x: 0.95, y: 0.35, size: 0.9, orbit: 0.11, period: 31_000, phase: 0.4 },
    { color: '#5FE0C8', opacity: 0.3, x: 0.5, y: 1.0, size: 1.1, orbit: 0.08, period: 38_000, phase: 0.75 },
  ] },
  alert: { top: '#1C0606', bottom: '#0A0303', lights: [
    { color: '#FF3B30', opacity: 0.4, x: 0.5, y: 0.0, size: 1.1, orbit: 0.02, period: 30_000, phase: 0 },
    { color: '#7A0F12', opacity: 0.6, x: 0.5, y: 1.0, size: 1.2, orbit: 0.02, period: 36_000, phase: 0.5 },
  ] },
};

/** A linear 0→1 clock that repeats forever (seamless when used through sin/cos). */
function useClock(period: number, animate: boolean) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (!animate) return;
    t.value = 0;
    t.value = withRepeat(withTiming(1, { duration: period, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(t);
  }, [animate, period, t]);
  return t;
}

const TAU = Math.PI * 2;

function Pool({ light, w, h, id, animate }: { light: Light; w: number; h: number; id: string; animate: boolean }) {
  const t = useClock(light.period, animate);
  const d = Math.max(w, h) * light.size;
  const style = useAnimatedStyle(() => {
    const a = (t.value + light.phase) * TAU;
    // A Lissajous orbit (x at 1×, y at 2× the frequency) reads as wandering, not circling.
    return {
      transform: [
        { translateX: Math.cos(a) * light.orbit * w },
        { translateY: Math.sin(a * 2) * light.orbit * 0.7 * h },
        { scale: 1 + Math.sin(a * 3) * 0.08 },
      ],
      opacity: 0.85 + Math.sin(a * 2 + 1) * 0.15,
    };
  });
  return <Animated.View renderToHardwareTextureAndroid shouldRasterizeIOS
    style={[styles.pool, { width: d, height: d, left: light.x * w - d / 2, top: light.y * h - d / 2 }, style]}>
    <Svg width="100%" height="100%">
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={light.color} stopOpacity={light.opacity} />
          <Stop offset="0.35" stopColor={light.color} stopOpacity={light.opacity * 0.55} />
          <Stop offset="0.7" stopColor={light.color} stopOpacity={light.opacity * 0.14} />
          <Stop offset="1" stopColor={light.color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  </Animated.View>;
}

/** The glass sheen: a wide, very faint diagonal band of light that crosses the screen every ~18 s. */
function Sheen({ t, w, h }: { t: SharedValue<number>; w: number; h: number }) {
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: (t.value * 2.4 - 1.2) * w }, { rotate: '-18deg' }],
    opacity: Math.sin(t.value * Math.PI),
  }));
  return <Animated.View renderToHardwareTextureAndroid style={[styles.sheen, { width: w * 0.9, height: h * 1.6, top: -h * 0.3 }, style]}>
    <LinearGradient colors={['#FFFFFF00', '#FFF0F80D', '#FFFFFF00']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
  </Animated.View>;
}

export const Backdrop = memo(function Backdrop({ variant }: { variant: BackdropVariant }) {
  const reduced = useReducedMotion();
  const animate = !reduced;
  const { width: w, height: h } = useWindowDimensions();
  const palette = PALETTES[variant];
  const calm = variant === 'alert' || variant === 'tide';
  const sheen = useClock(18_000, animate && !calm);

  return <View style={[StyleSheet.absoluteFill, styles.clip]} pointerEvents="none">
    <LinearGradient colors={[palette.top, palette.bottom]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
    {palette.lights.map((light, i) => <Pool key={`${variant}${i}`} id={`bd-${variant}-${i}`} light={light} w={w} h={h} animate={animate} />)}
    {!calm && <Sheen t={sheen} w={w} h={h} />}
    {/* Soft vignette keeps the edges deep, so text near the top and bottom bars stays readable. */}
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
      <Defs>
        <RadialGradient id="bd-vignette" cx="50%" cy="45%" r="78%">
          <Stop offset="0.5" stopColor="#000" stopOpacity={0} /><Stop offset="1" stopColor="#000" stopOpacity={0.5} />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#bd-vignette)" />
    </Svg>
  </View>;
});

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  pool: { position: 'absolute' },
  sheen: { position: 'absolute', left: 0 },
});
