// Liquid-glass page transition for swiping between tabs.
// `drag` runs from -1 (heading to the next tab, glass enters from the right) to 1 (previous tab, from the left).
// While the finger moves (|drag| ≤ 0.7) a frosted glass lens grows from that edge with the target tab's icon and
// name; on release it is driven to ±1, which sweeps the glass across the whole screen, the tab switches underneath,
// and `fade` dissolves it. Transform/opacity only, on the UI thread.
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { color } from '../../theme/tokens';
import { Icon, Label, Sparkle, type IconName } from './primitives';

export type VeilTarget = { name: string; label: string; icon: IconName } | null;

function Lens({ side, drag, fade, target }: { side: 'left' | 'right'; drag: SharedValue<number>; fade: SharedValue<number>; target: VeilTarget }) {
  const { width } = useWindowDimensions();
  const sign = side === 'left' ? 1 : -1;
  const style = useAnimatedStyle(() => {
    const p = Math.max(0, drag.value * sign);
    const w = interpolate(p, [0, 0.7, 1], [0, width * 0.42, width * 1.15], Extrapolation.CLAMP);
    return {
      width: w,
      opacity: fade.value * interpolate(p, [0, 0.08, 0.3], [0, 0.6, 1], Extrapolation.CLAMP),
      borderTopRightRadius: side === 'left' ? interpolate(p, [0, 0.7, 1], [400, 260, 0], Extrapolation.CLAMP) : 0,
      borderBottomRightRadius: side === 'left' ? interpolate(p, [0, 0.7, 1], [400, 260, 0], Extrapolation.CLAMP) : 0,
      borderTopLeftRadius: side === 'right' ? interpolate(p, [0, 0.7, 1], [400, 260, 0], Extrapolation.CLAMP) : 0,
      borderBottomLeftRadius: side === 'right' ? interpolate(p, [0, 0.7, 1], [400, 260, 0], Extrapolation.CLAMP) : 0,
    };
  });
  const content = useAnimatedStyle(() => {
    const p = Math.max(0, drag.value * sign);
    return {
      opacity: interpolate(p, [0.15, 0.45], [0, 1], Extrapolation.CLAMP),
      transform: [{ scale: interpolate(p, [0.15, 0.7, 1], [0.6, 1, 1.15], Extrapolation.CLAMP) }],
    };
  });
  if (!target) return null;
  return <Animated.View pointerEvents="none" style={[styles.lens, side === 'left' ? { left: 0 } : { right: 0 }, style]}>
    {Platform.OS !== 'android' && <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />}
    <LinearGradient colors={['#FFFFFF30', '#FFC4E11F', '#8EDBF51A']} start={{ x: side === 'left' ? 0 : 1, y: 0 }} end={{ x: side === 'left' ? 1 : 0, y: 1 }}
      style={StyleSheet.absoluteFill} />
    <View style={[styles.rim, side === 'left' ? { right: 0 } : { left: 0 }]} />
    <Animated.View style={[styles.content, side === 'left' ? { left: 28 } : { right: 28 }, content]}>
      <View style={styles.badge}>{target.name === 'ai' ? <Sparkle outline size={26} tint={color.onAccent} /> : <Icon name={target.icon} size={26} tint={color.onAccent} />}</View>
      <Label style={styles.title}>{target.label}</Label>
    </Animated.View>
  </Animated.View>;
}

export function SwipeVeil({ drag, fade, prev, next }: { drag: SharedValue<number>; fade: SharedValue<number>; prev: VeilTarget; next: VeilTarget }) {
  return <View style={StyleSheet.absoluteFill} pointerEvents="none">
    <Lens side="left" drag={drag} fade={fade} target={prev} />
    <Lens side="right" drag={drag} fade={fade} target={next} />
  </View>;
}

const styles = StyleSheet.create({
  lens: { position: 'absolute', top: 0, bottom: 0, overflow: 'hidden', backgroundColor: Platform.OS === 'android' ? '#2A1626E6' : '#1A0E1A66' },
  rim: { position: 'absolute', top: 0, bottom: 0, width: 1.5, backgroundColor: '#FFFFFF66' },
  content: { position: 'absolute', top: '42%', alignItems: 'center', gap: 10 },
  badge: { width: 58, height: 58, borderRadius: 16, backgroundColor: color.accent, alignItems: 'center', justifyContent: 'center',
    boxShadow: `0px 0px 24px ${color.accent}99` },
  title: { fontFamily: 'Anton_400', fontSize: 26, lineHeight: 32, letterSpacing: 1, textTransform: 'uppercase', color: color.text },
});
