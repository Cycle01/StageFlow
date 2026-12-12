import Feather from '@expo/vector-icons/Feather';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useIsFocused } from 'expo-router';
import { HeaderHeightContext } from 'expo-router/react-navigation';
import { createContext, useContext, useEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import {
  Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View,
  type PressableProps, type ScrollViewProps, type StyleProp, type TextProps, type ViewStyle,
} from 'react-native';
import { ScrollView as GestureScrollView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Ellipse, Path, RadialGradient, Stop, LinearGradient as SvgGradient } from 'react-native-svg';
import { aurora, color, radius, space, type } from '../../theme/tokens';
import { Atmosphere, Frost, type GlassTarget } from './Atmosphere';

export type IconName = ComponentProps<typeof Feather>['name'];

/** The four-point star used for the brand mark and AI, drawn filled or as an outline. */
export function Sparkle({ size = 20, tint = color.accent, outline }: { size?: number; tint?: string; outline?: boolean }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
    <Path d={outline ? 'M12 3c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7z' : 'M12 2c.7 5 3 7.3 8 8-5 .7-7.3 3-8 8-.7-5-3-7.3-8-8 5-.7 7.3-3 8-8z'}
      fill={outline ? 'none' : tint} stroke={outline ? tint : 'none'} strokeWidth={1.8} strokeLinejoin="round" />
  </Svg>;
}
/** The NIBIRU planet: a glowing pink sphere with a tilted ring, used as the brand mark next to STAGEFLOW. */
export function PlanetLogo({ size = 34 }: { size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
    <Defs>
      <RadialGradient id="planetBody" cx="36%" cy="30%" r="75%">
        <Stop offset="0" stopColor="#FFE3F1" /><Stop offset="0.45" stopColor={color.accent} /><Stop offset="1" stopColor="#7A2E6B" />
      </RadialGradient>
      <RadialGradient id="planetGlow" cx="50%" cy="50%" r="50%">
        <Stop offset="0.55" stopColor={color.accent} stopOpacity={0.45} /><Stop offset="1" stopColor={color.accent} stopOpacity={0} />
      </RadialGradient>
      <SvgGradient id="planetRing" x1="0" y1="0" x2="1" y2="0">
        <Stop offset="0" stopColor="#8EDBF5" /><Stop offset="0.5" stopColor="#FFFFFF" /><Stop offset="1" stopColor={color.accent2} />
      </SvgGradient>
    </Defs>
    <Circle cx="24" cy="24" r="23" fill="url(#planetGlow)" />
    {/* back half of the ring, behind the planet */}
    <Path d="M5 27.5 C 6 21, 42 15.5, 43 20.5" fill="none" stroke="url(#planetRing)" strokeWidth={2.6} strokeLinecap="round" opacity={0.55} />
    <Circle cx="24" cy="24" r="12.5" fill="url(#planetBody)" />
    <Ellipse cx="20" cy="19" rx="4" ry="2.4" fill="#FFFFFF" opacity={0.35} transform="rotate(-25 20 19)" />
    {/* front half of the ring, over the planet */}
    <Path d="M43 20.5 C 44 26, 8 33.5, 5 27.5" fill="none" stroke="url(#planetRing)" strokeWidth={2.8} strokeLinecap="round" />
    <Circle cx="39" cy="9" r="1.4" fill="#FFFFFF" /><Circle cx="9" cy="12" r="0.9" fill="#FFFFFF" opacity={0.7} />
  </Svg>;
}

/** Soft coloured glow around buttons and highlighted cards (box-shadow works on web and the new RN architecture). */
export function glow(tint: string, strength: 'soft' | 'strong' = 'soft'): ViewStyle {
  const shadow = strength === 'strong' ? `0px 0px 22px ${tint}80, 0px 6px 18px ${tint}40` : `0px 0px 14px ${tint}40`;
  return { boxShadow: shadow } as ViewStyle;
}

/** A Pressable that springs down a little under the finger and back when released. */
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
export function Springy({ style, children, scaleTo = 0.95, onPressIn, onPressOut, ...props }: PressableProps & {
  style?: StyleProp<ViewStyle>; scaleTo?: number; children?: ReactNode;
}) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return <AnimatedPressable {...props}
    onPressIn={(event) => { scale.value = withSpring(scaleTo, { damping: 18, stiffness: 420 }); onPressIn?.(event); }}
    onPressOut={(event) => { scale.value = withSpring(1, { damping: 12, stiffness: 260 }); onPressOut?.(event); }}
    style={[style, animated]}>{children}</AnimatedPressable>;
}

/**
 * Horizontal chip row. Touch scrolling works everywhere; on web (mouse) the wheel scrolls sideways and
 * the row can be dragged, so every category is reachable without a trackpad.
 */
export function HScroll({ children, style, contentContainerStyle }: {
  children: ReactNode; style?: StyleProp<ViewStyle>; contentContainerStyle?: StyleProp<ViewStyle>;
}) {
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = (ref.current as unknown as { getScrollableNode?: () => HTMLElement })?.getScrollableNode?.();
    if (!node) return;
    let down = false, startX = 0, startLeft = 0, moved = false;
    const wheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || node.scrollWidth <= node.clientWidth) return;
      event.preventDefault(); node.scrollLeft += event.deltaY;
    };
    const press = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      down = true; moved = false; startX = event.clientX; startLeft = node.scrollLeft;
    };
    const move = (event: PointerEvent) => {
      if (!down) return;
      const dx = event.clientX - startX;
      if (Math.abs(dx) > 4) moved = true;
      node.scrollLeft = startLeft - dx;
    };
    const release = () => { down = false; };
    // A drag must not also click the chip it started on.
    const click = (event: MouseEvent) => { if (moved) { event.stopPropagation(); event.preventDefault(); moved = false; } };
    node.addEventListener('wheel', wheel, { passive: false });
    node.addEventListener('pointerdown', press);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', release);
    node.addEventListener('click', click, true);
    node.style.cursor = 'grab';
    return () => {
      node.removeEventListener('wheel', wheel); node.removeEventListener('pointerdown', press);
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', release);
      node.removeEventListener('click', click, true);
    };
  }, []);
  // On phones the gesture-handler ScrollView takes part in gesture arbitration, so a sideways drag on a chip row
  // scrolls the row instead of swiping to the next tab.
  const Scroller = (Platform.OS === 'web' ? ScrollView : GestureScrollView) as typeof ScrollView;
  return <Scroller ref={ref} horizontal showsHorizontalScrollIndicator={false} style={style}
    contentContainerStyle={[{ gap: 8, alignItems: 'center' }, contentContainerStyle]}>{children}</Scroller>;
}

export function Icon({ name, size = 20, tint = color.text }: { name: IconName; size?: number; tint?: string }) {
  return <Feather name={name} size={size} color={tint} />;
}

interface LabelProps extends TextProps {
  variant?: keyof typeof type;
  tint?: string;
}
export function Label({ variant = 'body', tint = color.text, style, ...props }: LabelProps) {
  return <Text {...props} style={[type[variant], { color: tint }, style]} />;
}

/** Ink card. A tint gives it a coloured rim and a faint glow of that colour (no bar along the top). */
export function Card({ children, style, tint }: { children: ReactNode; style?: StyleProp<ViewStyle>; tint?: string }) {
  // Liquid glass: translucent so the moving background shows through, a live blur on iOS (cheap there),
  // and a soft light sheen from the top edge.
  return <View style={[styles.card, tint && { borderColor: tint + '55', ...glow(tint) }, style]}>
    {Platform.OS === 'ios' && <BlurView intensity={28} tint="dark" style={StyleSheet.absoluteFill} pointerEvents="none" />}
    <LinearGradient colors={['#FFFFFF14', '#FFFFFF05', '#FFFFFF00']} locations={[0, 0.35, 1]} start={{ x: 0.2, y: 0 }} end={{ x: 0.5, y: 1 }}
      pointerEvents="none" style={StyleSheet.absoluteFill} />
    {tint && <LinearGradient colors={[tint + '1F', tint + '00']} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 0.8 }}
      pointerEvents="none" style={StyleSheet.absoluteFill} />}
    <Specular />
    {children}
  </View>;
}

/** Liquid-glass specular edge: a thin bright line along the top rim that fades out toward both corners. */
export function Specular() {
  return <LinearGradient colors={['#FFFFFF00', '#FFF4FA66', '#FFFFFF00']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
    pointerEvents="none" style={styles.specular} />;
}

export function Glass({ children, style, target, photo, intensity }: {
  children: ReactNode; style?: StyleProp<ViewStyle>; target?: GlassTarget; photo?: boolean; intensity?: number;
}) {
  const corner = StyleSheet.flatten(style)?.borderRadius;
  return <View style={[styles.glass, style]}>
    <Frost target={target} blend={photo ? 'photo' : 'glass'} intensity={intensity}
      corner={typeof corner === 'number' ? corner : radius.lg} />
    {children}
  </View>;
}

export const liquidRim = {
  borderWidth: 1,
  borderColor: '#FFEAF546',
  borderTopColor: '#FFEAF575',
  borderBottomColor: '#FFC4E12F',
  overflow: 'hidden',
} satisfies ViewStyle;

const liquidFills = {
  quiet: ['#FFEAF515', '#FFC4E10D', '#FFEAF508'],
  selected: [color.accent + '3D', color.accent + '2A', aurora[2] + '30'],
  accent: [color.accent, color.accent, color.accent],
} as const;

export function LiquidFill({ tone = 'quiet', pressed = false }: {
  tone?: keyof typeof liquidFills; pressed?: boolean;
}) {
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    <LinearGradient colors={liquidFills[tone]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.9 }}
      style={StyleSheet.absoluteFill} />
    <LinearGradient colors={pressed ? ['#FFEAF53D', '#FFEAF519', '#FFEAF50B'] : ['#FFEAF524', '#FFEAF505', '#FFEAF500']}
      locations={[0, 0.42, 0.88]} style={StyleSheet.absoluteFill} />
  </View>;
}

export function PageIntro({ title, note, icon, onIconPress, iconLabel }: {
  title: string; note?: string; icon?: IconName; onIconPress?: () => void; iconLabel?: string;
}) {
  return <View style={styles.intro}>
    <View style={{ flex: 1, gap: 5 }}>
      <Label variant="displayXl" accessibilityRole="header">{title}</Label>
      {note && <Label variant="caption" tint={color.textMuted}>{note}</Label>}
    </View>
    {icon && (onIconPress
      ? <Springy accessibilityRole="button" accessibilityLabel={iconLabel ?? title} onPress={onIconPress} style={[styles.introIcon, styles.introButton, glow(color.cyan)]}>
        <LiquidFill /><Icon name={icon} tint={color.cyan} size={22} />
      </Springy>
      : <Glass style={styles.introIcon} intensity={24}><Icon name={icon} tint={color.cyan} size={22} /></Glass>)}
  </View>;
}

/** Big screen title with an optional muted line under it and one round action on the right. */
export function TitleBar({ title, note, onNotePress, action }: {
  title: string; note?: string; onNotePress?: () => void; action?: ReactNode;
}) {
  return <View style={styles.titleBar}>
    <View style={{ flex: 1, gap: 4 }}>
      <Label variant="displayXl" accessibilityRole="header">{title}</Label>
      {note && (onNotePress
        ? <Pressable accessibilityRole="button" onPress={onNotePress} hitSlop={8}><Label variant="caption" tint={color.textMuted}>{note}</Label></Pressable>
        : <Label variant="caption" tint={color.textMuted}>{note}</Label>)}
    </View>
    {action}
  </View>;
}

/** A 48 px round glass button, as used in the top-right corner of each tab. */
export function RoundButton({ icon, label, onPress, tint = color.text, children }: {
  icon?: IconName; label: string; onPress: () => void; tint?: string; children?: ReactNode;
}) {
  return <Springy accessibilityRole="button" accessibilityLabel={label} onPress={onPress} scaleTo={0.9} style={styles.round}>
    <LiquidFill />
    {icon ? <Icon name={icon} tint={tint} size={20} /> : children}
  </Springy>;
}

/** The plum glass hero panel with a blush glow in its top-right corner. */
export function Panel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.panel, style]}>
    <LinearGradient colors={[color.panelTop, color.panelBottom]} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 1 }}
      pointerEvents="none" style={StyleSheet.absoluteFill} />
    {children}
  </View>;
}

export function Pill({ children, tint = color.textMuted, icon }: { children: ReactNode; tint?: string; icon?: IconName }) {
  return <View style={[styles.pill, { borderColor: tint + '66', backgroundColor: tint + '24' }]}>
    {icon && <Icon name={icon} size={15} tint={tint} />}
    <Label variant="caption" tint={tint}>{children}</Label>
  </View>;
}

export function Chip({ title, selected, onPress, icon }: { title: string; selected: boolean; onPress: () => void; icon?: IconName }) {
  return <Springy onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }} style={styles.chipHit} scaleTo={0.93}>
    <View style={[styles.chip, icon && styles.chipWithIcon, selected && [styles.chipOn, glow(color.accent)]]}>
      {icon && <Feather name={icon} size={14} color={selected ? color.onAccent : color.textMuted} />}
      <Label variant="caption" tint={selected ? color.onAccent : color.textMuted} style={selected && styles.strong} numberOfLines={1}>{title}</Label>
    </View>
  </Springy>;
}

export function Segments<Value extends string>({ options, value, onChange }: {
  options: readonly { value: Value; label: string }[]; value: Value; onChange: (value: Value) => void;
}) {
  return <Glass style={styles.segments} intensity={28}>
    {options.map((option) => {
      const selected = value === option.value;
      return <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected }}
        onPress={() => onChange(option.value)} style={[styles.segment, selected && [styles.chipOn, glow(color.accent)]]}>
        {({ pressed }) => <>
          {!selected && pressed && <LiquidFill pressed />}
          <Label variant="caption" tint={selected ? color.onAccent : color.textMuted} numberOfLines={1} style={selected && styles.strong}>{option.label}</Label>
        </>}
      </Pressable>;
    })}
  </Glass>;
}

export function Action({ title, label, icon, onPress, secondary, disabled, style }: {
  title: string;
  label?: string;
  icon?: IconName;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return <Springy
    accessibilityRole="button" accessibilityLabel={label ?? title} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={[styles.action, secondary ? styles.actionGhost : [styles.actionSolid, !disabled && glow(color.accent, 'strong')], style, disabled && styles.disabled]}
  >
    {!secondary && <LinearGradient colors={['#FFC4E1', color.accent, '#F27DB8']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      pointerEvents="none" style={StyleSheet.absoluteFill} />}
    {icon && <Icon name={icon} size={18} tint={secondary ? color.text : color.onAccent} />}
    <Label variant="caption" tint={secondary ? color.text : color.onAccent} style={styles.actionLabel}>{title}</Label>
  </Springy>;
}

export function IconButton({ icon, label, onPress, tint = color.text }: {
  icon: IconName; label: string; onPress: () => void; tint?: string;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.iconHit}>
    {({ pressed }) => <View style={[styles.iconFace, pressed && styles.pressed]}>
      <LiquidFill pressed={pressed} />
      <Icon name={icon} tint={tint} size={19} />
    </View>}
  </Pressable>;
}

export const FloatingDockInset = createContext(0);

export function Screen({ contentContainerStyle, children, safeTop, footer, ...props }: ScrollViewProps & { safeTop?: boolean; footer?: ReactNode }) {
  const dockInset = useContext(FloatingDockInset);
  const { bottom, top } = useSafeAreaInsets();
  // Stack screens have a transparent header floating over them (Back button on the page's own gradient).
  const header = useContext(HeaderHeightContext) ?? 0;
  const focused = useIsFocused();
  return <View style={styles.screen} aria-hidden={!focused} importantForAccessibility={focused ? 'auto' : 'no-hide-descendants'}><Atmosphere>
    <ScrollView {...props} showsVerticalScrollIndicator={false} contentContainerStyle={[
      styles.screenContent, { paddingBottom: space['2xl'] + Math.max(dockInset, bottom) + (footer ? 80 : 0) },
      safeTop && { paddingTop: top + space.xl }, header > 0 && { paddingTop: header + space.sm }, contentContainerStyle,
    ]}>
      {children}
    </ScrollView>
    {footer && <View style={[styles.footer, { bottom: Math.max(dockInset, bottom) + 12 }]}>{footer}</View>}
  </Atmosphere></View>;
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const safe = useSafeAreaInsets();
  return <Modal transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
    <View style={styles.modal}>
      <Pressable accessibilityRole="button" accessibilityLabel="Dismiss sheet" style={StyleSheet.absoluteFill} onPress={onClose} />
      <View accessibilityViewIsModal style={[styles.sheet, { paddingBottom: Math.max(safe.bottom, space.lg) }]}>
        <Frost blend="sheet" intensity={64} />
        <View style={styles.sheetHandle} />
        <View style={styles.sheetHeader}>
          <Label variant="displayLg" style={{ flex: 1 }}>{title}</Label>
          <IconButton icon="x" label="Close" onPress={onClose} />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" bounces={false} contentContainerStyle={styles.sheetContent}>
          {children}
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

export const ui = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  wrap: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
});

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.canvas },
  screenContent: { paddingHorizontal: space.xl, paddingTop: space.lg, gap: space.lg },
  card: { padding: space.lg, gap: 12, backgroundColor: Platform.OS === 'ios' ? '#1E0E1B66' : '#1E0E1BA6', overflow: 'hidden',
    borderRadius: radius.md, borderWidth: 1, borderColor: color.hairline, borderTopColor: '#FFEAF538' },
  cardBar: { position: 'absolute', left: 0, right: 0, top: 0, height: 3 },
  specular: { position: 'absolute', left: '8%', right: '8%', top: 0, height: 1 },
  glass: { overflow: 'hidden', borderRadius: radius.lg, borderWidth: 1, borderColor: color.hairline, borderTopColor: '#FFEAF540' },
  titleBar: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  round: { ...liquidRim, width: 48, height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  panel: { overflow: 'hidden', borderRadius: radius.lg, borderWidth: 1, borderColor: color.accent2 + '33', padding: space.xl },
  footer: { position: 'absolute', left: space.xl, right: space.xl },
  intro: { minHeight: 84, flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: 8 },
  introIcon: { width: 52, height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  introButton: { ...liquidRim, borderColor: color.cyan + '66' },
  segments: { flexDirection: 'row', borderRadius: radius.md, padding: 4, gap: 4 },
  segment: { flex: 1, minHeight: 48, paddingHorizontal: 12, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
    ...liquidRim, borderColor: 'transparent', borderTopColor: 'transparent', borderBottomColor: 'transparent' },
  pill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, paddingHorizontal: 12,
    paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1 },
  chipHit: { minHeight: 48, justifyContent: 'center', maxWidth: '100%' },
  chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill,
    borderWidth: 1, borderColor: color.hairline, backgroundColor: color.surface },
  chipWithIcon: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipOn: { backgroundColor: color.accent, borderColor: color.accent },
  strong: { fontFamily: 'Inter_700' },
  selectedRim: { borderColor: color.accent + '88', borderTopColor: color.accent + 'AA', borderBottomColor: color.accent + '66' },
  action: { minHeight: 50, paddingVertical: 10, paddingHorizontal: 18, borderRadius: radius.pill, gap: 8, overflow: 'hidden',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  actionSolid: { backgroundColor: color.accent },
  actionGhost: { borderWidth: 1.5, borderColor: color.accent2 + '66', backgroundColor: '#FFEAF508' },
  actionLabel: { fontFamily: 'Inter_700', fontSize: 14, letterSpacing: 0.6, textTransform: 'uppercase', textAlign: 'center' },
  disabled: { opacity: 0.45 },
  pressed: { transform: [{ scale: 0.96 }], opacity: 0.9 },
  iconHit: { minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' },
  iconFace: { width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center',
    ...liquidRim },
  modal: { flex: 1, backgroundColor: '#0B050A80', alignItems: 'center', justifyContent: 'flex-end' },
  sheet: { maxWidth: 540, width: '100%', maxHeight: Platform.OS === 'web' ? '80%' : '75%',
    borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, borderWidth: 1, overflow: 'hidden',
    borderColor: '#FFEAF540', backgroundColor: '#22101F70', paddingHorizontal: space.xl },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 8 },
  sheetHandle: { width: 36, height: 4, marginTop: 10, alignSelf: 'center', borderRadius: radius.round, backgroundColor: '#FFFFFF4D' },
  sheetContent: { gap: space.md },
});
