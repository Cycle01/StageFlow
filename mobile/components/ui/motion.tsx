// Motion pieces for the Night Poster layout. All are short (≤ 700 ms), never bounce, and respect
// the system "reduce motion" setting through Reanimated's ReduceMotion.System default.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, {
  Easing, FadeInDown, FlipInXUp, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming,
} from 'react-native-reanimated';
import { color, radius } from '../../theme/tokens';
import { Label } from './primitives';

/** Fades and lifts its children in, staggered by index (lists, grids, cards on a screen). */
export function Reveal({ index = 0, children, style }: { index?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  // Only the first screenful animates in: long lists on mid-range Android stutter when every row animates.
  if (index > 8) return <Animated.View style={style}>{children}</Animated.View>;
  return <Animated.View entering={FadeInDown.delay(Math.min(index, 12) * 55).duration(420).easing(Easing.out(Easing.cubic))} style={style}>
    {children}
  </Animated.View>;
}

/** Endless news ticker in the accent colour (Live tab). */
export function Ticker({ items }: { items: string[] }) {
  const text = `${items.join('   ·   ')}   ·   `;
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);
  useEffect(() => {
    if (!width) return;
    x.value = 0;
    x.value = withRepeat(withTiming(-width, { duration: width * 28, easing: Easing.linear }), -1, false);
  }, [width, text]); // eslint-disable-line react-hooks/exhaustive-deps
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return <View style={styles.ticker} accessibilityRole="text" accessibilityLabel={items.join('. ')}>
    <Animated.View style={[styles.tickerRow, style]}>
      <Text style={styles.tickerText} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>{text}</Text>
      <Text style={styles.tickerText}>{text}</Text>
      <Text style={styles.tickerText}>{text}</Text>
    </Animated.View>
  </View>;
}

/** Counts up to a number when it first appears or changes (wallet balance, countdowns). */
export function useCountUp(value: number, ms = 700) {
  const [shown, setShown] = useState(value);
  const from = useRef(0);
  useEffect(() => {
    const start = Date.now(), a = from.current;
    let frame = 0;
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / ms);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(a + (value - a) * eased);
      if (t < 1) frame = requestAnimationFrame(tick); else from.current = value;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, ms]);
  return shown;
}

/** Text that flips in like a split-flap board whenever it changes (departure minutes, queue minutes). */
export function FlipText({ text, style }: { text: string; style?: StyleProp<TextStyle> }) {
  return <View style={styles.flipClip}>
    <Animated.Text key={text} entering={FlipInXUp.duration(380)} style={style}>{text}</Animated.Text>
  </View>;
}

/** Vertical bar chart whose bars grow from the baseline, one after another. */
export function Bars({ values, labels, max, tint = color.accent, height = 96, highlight, format }: {
  values: number[]; labels?: string[]; max?: number; tint?: string; height?: number; highlight?: number;
  format?: (value: number) => string;
}) {
  const top = max ?? Math.max(1, ...values);
  return <View accessibilityRole="image" accessibilityLabel={values.map((v, i) => `${labels?.[i] ?? i}: ${format ? format(v) : v}`).join(', ')}>
    <View style={[styles.bars, { height }]}>
      {values.map((value, index) => <Bar key={index} index={index} fraction={value / top} height={height}
        tint={highlight === index ? color.text : tint} />)}
    </View>
    {labels && <View style={styles.axis}>
      {labels.map((label, index) => <Label key={index} variant="micro" tint={color.textMuted} style={styles.axisLabel} numberOfLines={1}>{label}</Label>)}
    </View>}
  </View>;
}

function Bar({ index, fraction, height, tint }: { index: number; fraction: number; height: number; tint: string }) {
  const h = useSharedValue(0);
  useEffect(() => {
    h.value = withDelay(index * 55, withTiming(Math.max(2, fraction * height), { duration: 650, easing: Easing.out(Easing.cubic) }));
  }, [fraction, height]); // eslint-disable-line react-hooks/exhaustive-deps
  const style = useAnimatedStyle(() => ({ height: h.value }));
  return <Animated.View style={[styles.bar, { backgroundColor: tint }, style]} />;
}

/** Horizontal meter that fills from the left. */
export function Meter({ fraction, tint = color.accent, height = 8, delay = 0 }: { fraction: number; tint?: string; height?: number; delay?: number }) {
  const w = useSharedValue(0);
  useEffect(() => {
    w.value = withDelay(delay, withTiming(Math.max(0, Math.min(1, fraction)), { duration: 800, easing: Easing.out(Easing.cubic) }));
  }, [fraction]); // eslint-disable-line react-hooks/exhaustive-deps
  const style = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return <View style={[styles.track, { height }]}><Animated.View style={[styles.fill, { backgroundColor: tint }, style]} /></View>;
}

/** Small blinking "live" dot. */
export function LiveDot({ tint = color.crimson }: { tint?: string }) {
  const o = useSharedValue(1);
  useEffect(() => {
    o.value = withRepeat(withSequence(withTiming(0.25, { duration: 700 }), withTiming(1, { duration: 700 })), -1, false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[styles.liveDot, { backgroundColor: tint }, style]} />;
}

const styles = StyleSheet.create({
  ticker: { overflow: 'hidden', backgroundColor: color.accent, marginHorizontal: -24, paddingVertical: 8 },
  tickerRow: { flexDirection: 'row', width: 10000 },
  tickerText: { fontFamily: 'Inter_700', fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', color: color.onAccent },
  flipClip: { overflow: 'hidden' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 5 },
  bar: { flex: 1, borderTopLeftRadius: radius.sm, borderTopRightRadius: radius.sm },
  axis: { flexDirection: 'row', gap: 5, marginTop: 6 },
  axisLabel: { flex: 1, textAlign: 'center', fontSize: 10, letterSpacing: 0.2 },
  track: { backgroundColor: color.hairline, borderRadius: radius.sm, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.sm },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  typing: { flexDirection: 'row', gap: 5, paddingVertical: 8 },
  typingDot: { width: 7, height: 7, borderRadius: 2 },
});

/** Three dots that bounce in turn while the AI is answering. */
export function TypingDots({ tint = color.accent }: { tint?: string }) {
  return <View style={styles.typing} accessibilityLabel="Answering">
    {[0, 1, 2].map((index) => <Dot key={index} index={index} tint={tint} />)}
  </View>;
}
function Dot({ index, tint }: { index: number; tint: string }) {
  const y = useSharedValue(0);
  useEffect(() => {
    y.value = withDelay(index * 140, withRepeat(withSequence(withTiming(-5, { duration: 260 }), withTiming(0, { duration: 260 })), -1, false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View style={[styles.typingDot, { backgroundColor: tint }, style]} />;
}
