// Light liquid glass for the Live page: a brighter, frostier surface than the standard ink card.
// Layers, back to front: real backdrop blur (iOS and web; Android gets a slightly denser tint instead, its blur
// re-renders the moving background every frame), a milky white fill that is brighter at the top-left, a soft
// pool of the card's colour at the bottom, a bright rim with a specular top edge, and every few seconds a glint
// of light that slides across the glass. The glint is transform-only on the UI thread and off with Reduce Motion.
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming,
} from 'react-native-reanimated';
import { useState } from 'react';
import { radius } from '../../theme/tokens';

function Glint({ width, delay }: { width: number; delay: number }) {
  const reduced = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduced || !width) return;
    t.value = withDelay(delay, withRepeat(withSequence(
      withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) }),
      withTiming(1, { duration: 5200 }), // rest
      withTiming(0, { duration: 0 }),
    ), -1, false));
    return () => cancelAnimation(t);
  }, [reduced, width, delay, t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value > 0 && t.value < 1 ? 1 : 0,
    transform: [{ translateX: -width * 0.6 + t.value * width * 1.9 }, { rotate: '18deg' }],
  }));
  if (reduced || !width) return null;
  return <Animated.View pointerEvents="none" style={[styles.glint, { width: Math.max(60, width * 0.28) }, style]}>
    <LinearGradient colors={['#FFFFFF00', '#FFFFFF2E', '#FFFFFF00']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
  </Animated.View>;
}

export function LiquidGlass({ children, style, tint, glint = true, delay = 0, corner = radius.lg }: {
  children?: ReactNode; style?: StyleProp<ViewStyle>; tint?: string; glint?: boolean; delay?: number; corner?: number;
}) {
  const [width, setWidth] = useState(0);
  const blur = Platform.OS !== 'android';
  return <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
    style={[styles.glass, { borderRadius: corner }, tint && { boxShadow: `0px 10px 30px #00000059, 0px 0px 22px ${tint}33` } as ViewStyle, style]}>
    {blur && <BlurView intensity={34} tint="dark" style={StyleSheet.absoluteFill} pointerEvents="none" />}
    <LinearGradient pointerEvents="none" style={StyleSheet.absoluteFill}
      colors={blur ? ['#FFFFFF2B', '#FFFFFF12', '#FFFFFF08'] : ['#FFFFFF33', '#FFFFFF1A', '#FFFFFF10']}
      locations={[0, 0.45, 1]} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 1 }} />
    {tint && <LinearGradient pointerEvents="none" style={StyleSheet.absoluteFill}
      colors={[tint + '00', tint + '1A', tint + '38']} locations={[0.35, 0.75, 1]} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} />}
    <LinearGradient pointerEvents="none" style={styles.specular} colors={['#FFFFFF00', '#FFFFFFB3', '#FFFFFF00']}
      start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} />
    {glint && <Glint width={width} delay={delay} />}
    {children}
  </View>;
}

const styles = StyleSheet.create({
  glass: { overflow: 'hidden', borderWidth: 1, borderColor: '#FFFFFF2E', borderTopColor: '#FFFFFF66', borderBottomColor: '#FFFFFF1A',
    backgroundColor: Platform.OS === 'android' ? '#2A1A2ACC' : '#1A101A55', boxShadow: '0px 10px 30px #00000059' } as ViewStyle,
  specular: { position: 'absolute', top: 0, left: '6%', right: '6%', height: 1.5 },
  glint: { position: 'absolute', top: '-40%', bottom: '-40%', left: 0 },
});
