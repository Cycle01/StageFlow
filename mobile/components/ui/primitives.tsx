import Feather from '@expo/vector-icons/Feather';
import { LinearGradient } from 'expo-linear-gradient';
import { useIsFocused } from 'expo-router';
import { createContext, useContext, type ComponentProps, type ReactNode } from 'react';
import {
  Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View,
  type ScrollViewProps, type StyleProp, type TextProps, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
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

/** Flat ink card (Night Poster layout). A tint draws a 3 px colour bar along the top edge. */
export function Card({ children, style, tint }: { children: ReactNode; style?: StyleProp<ViewStyle>; tint?: string }) {
  return <View style={[styles.card, style]}>
    {tint && <View pointerEvents="none" style={[styles.cardBar, { backgroundColor: tint }]} />}
    {children}
  </View>;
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

export function PageIntro({ title, note, icon }: { title: string; note?: string; icon?: IconName }) {
  return <View style={styles.intro}>
    <View style={{ flex: 1, gap: 5 }}>
      <Label variant="displayXl" accessibilityRole="header">{title}</Label>
      {note && <Label variant="caption" tint={color.textMuted}>{note}</Label>}
    </View>
    {icon && <Glass style={styles.introIcon} intensity={24}>
      <Icon name={icon} tint={color.cyan} size={22} />
    </Glass>}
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
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => [styles.round, pressed && styles.pressed]}>
    <LiquidFill />
    {icon ? <Icon name={icon} tint={tint} size={20} /> : children}
  </Pressable>;
}

/** The plum glass hero panel with a blush glow in its top-right corner. */
export function Panel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.panel, style]}>
    <LinearGradient colors={[color.panelTop, color.panelBottom]} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 1 }}
      pointerEvents="none" style={StyleSheet.absoluteFill} />
    <View pointerEvents="none" style={[styles.cardBar, { backgroundColor: color.accent, height: 4 }]} />
    {children}
  </View>;
}

export function Pill({ children, tint = color.textMuted, icon }: { children: ReactNode; tint?: string; icon?: IconName }) {
  return <View style={[styles.pill, { borderColor: tint + '66', backgroundColor: tint + '24' }]}>
    {icon && <Icon name={icon} size={15} tint={tint} />}
    <Label variant="caption" tint={tint}>{children}</Label>
  </View>;
}

export function Chip({ title, selected, onPress }: { title: string; selected: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }} style={styles.chipHit}>
    {({ pressed }) => <View style={[styles.chip, selected && styles.chipOn, pressed && styles.pressed]}>
      <Label variant="caption" tint={selected ? color.onAccent : color.textMuted} style={selected && styles.strong}>{title}</Label>
    </View>}
  </Pressable>;
}

export function Segments<Value extends string>({ options, value, onChange }: {
  options: readonly { value: Value; label: string }[]; value: Value; onChange: (value: Value) => void;
}) {
  return <Glass style={styles.segments} intensity={28}>
    {options.map((option) => {
      const selected = value === option.value;
      return <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected }}
        onPress={() => onChange(option.value)} style={[styles.segment, selected && styles.chipOn]}>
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
  return <Pressable
    accessibilityRole="button" accessibilityLabel={label ?? title} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.action, secondary ? styles.actionGhost : styles.actionSolid, style, pressed && styles.pressed, disabled && styles.disabled]}
  >
    {() => <>
      {icon && <Icon name={icon} size={18} tint={secondary ? color.text : color.onAccent} />}
      <Label variant="caption" tint={secondary ? color.text : color.onAccent} style={styles.actionLabel}>{title}</Label>
    </>}
  </Pressable>;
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
  const focused = useIsFocused();
  return <View style={styles.screen} aria-hidden={!focused} importantForAccessibility={focused ? 'auto' : 'no-hide-descendants'}><Atmosphere>
    <ScrollView {...props} showsVerticalScrollIndicator={false} contentContainerStyle={[
      styles.screenContent, { paddingBottom: space['2xl'] + Math.max(dockInset, bottom) + (footer ? 80 : 0) },
      safeTop && { paddingTop: top + space.xl }, contentContainerStyle,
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
  card: { padding: space.lg, gap: 12, backgroundColor: color.surface, overflow: 'hidden',
    borderRadius: radius.md, borderWidth: 1, borderColor: color.hairline },
  cardBar: { position: 'absolute', left: 0, right: 0, top: 0, height: 3 },
  glass: { overflow: 'hidden', borderRadius: radius.lg, borderWidth: 1, borderColor: color.hairline, borderTopColor: '#FFEAF540' },
  titleBar: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  round: { ...liquidRim, width: 48, height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  panel: { overflow: 'hidden', borderRadius: radius.lg, borderWidth: 1, borderColor: color.accent2 + '33', padding: space.xl },
  footer: { position: 'absolute', left: space.xl, right: space.xl },
  intro: { minHeight: 84, flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: 8 },
  introIcon: { width: 52, height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  segments: { flexDirection: 'row', borderRadius: radius.md, padding: 4, gap: 4 },
  segment: { flex: 1, minHeight: 48, paddingHorizontal: 12, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
    ...liquidRim, borderColor: 'transparent', borderTopColor: 'transparent', borderBottomColor: 'transparent' },
  pill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, paddingHorizontal: 12,
    paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1 },
  chipHit: { minHeight: 48, justifyContent: 'center', maxWidth: '100%' },
  chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill,
    borderWidth: 1, borderColor: color.hairline, backgroundColor: color.surface },
  chipOn: { backgroundColor: color.accent, borderColor: color.accent },
  strong: { fontFamily: 'Inter_700' },
  selectedRim: { borderColor: color.accent + '88', borderTopColor: color.accent + 'AA', borderBottomColor: color.accent + '66' },
  action: { minHeight: 50, paddingVertical: 10, paddingHorizontal: 18, borderRadius: radius.pill, gap: 8, overflow: 'hidden',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  actionSolid: { backgroundColor: color.accent },
  actionGhost: { borderWidth: 1.5, borderColor: color.accent2 + '66', backgroundColor: 'transparent' },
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
