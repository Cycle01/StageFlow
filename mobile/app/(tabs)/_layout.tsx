import { router, Tabs, useSegments } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { Keyboard, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Atmosphere } from '../../components/ui/Atmosphere';
import { ZonePickerSheet } from '../../components/ui/Header';
import { SwipeVeil, type VeilTarget } from '../../components/ui/SwipeVeil';
import { FloatingDockInset, Glass, Icon, Label, LiquidFill, Sparkle, type IconName } from '../../components/ui/primitives';
import { refreshLive } from '../../services/sync';
import { color, radius } from '../../theme/tokens';

const tabs: Record<string, { label: string; icon: IconName; href: '/live' | '/map' | '/crowd' | '/ai' | '/wallet' }> = {
  live: { label: 'Live', icon: 'activity', href: '/live' },
  map: { label: 'Map', icon: 'map', href: '/map' },
  crowd: { label: 'Crowd', icon: 'users', href: '/crowd' },
  ai: { label: 'AI', icon: 'zap', href: '/ai' },
  wallet: { label: 'Wallet', icon: 'credit-card', href: '/wallet' },
};

export const unstable_settings = { anchor: 'live' };
const ORDER = ['live', 'map', 'crowd', 'ai', 'wallet'] as const;
const veilTarget = (name: string | undefined): VeilTarget => (name && tabs[name] ? { name, label: tabs[name].label, icon: tabs[name].icon } : null);

export default function TabsLayout() {
  const { bottom } = useSafeAreaInsets();
  const dockBottom = Math.max(16, bottom);
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  // Swipe between tabs (not on the Map: there a sideways drag pans the map). See components/ui/SwipeVeil.tsx.
  const segments = useSegments();
  const current = (segments as string[])[1] ?? 'live';
  const at = ORDER.indexOf(current as (typeof ORDER)[number]);
  const prev = at > 0 ? ORDER[at - 1] : undefined;
  const next = at >= 0 && at < ORDER.length - 1 ? ORDER[at + 1] : undefined;
  const { width } = useWindowDimensions();
  const drag = useSharedValue(0);
  const pill = useSharedValue(0);
  const fade = useSharedValue(1);
  const busy = useSharedValue(false);
  const go = (name: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    router.navigate(tabs[name].href);
  };
  const swipe = Gesture.Pan()
    .enabled(current !== 'map' && !typing)
    .activeOffsetX([-22, 22]).failOffsetY([-14, 14])
    .onUpdate((e) => {
      if (busy.value) return;
      const raw = e.translationX / width;
      const allowed = (raw > 0 && !!prev) || (raw < 0 && !!next);
      // Rubber band toward a missing neighbour, so the first and last tabs still feel elastic.
      const value = allowed ? Math.max(-0.7, Math.min(0.7, raw * 1.2)) : raw * 0.15;
      drag.value = value;
      pill.value = value;
    })
    .onEnd((e) => {
      if (busy.value) return;
      const dir = e.translationX > 0 ? 1 : -1;
      const target = dir > 0 ? prev : next;
      const far = Math.abs(e.translationX) > width * 0.22 || Math.abs(e.velocityX) > 650;
      pill.value = withSpring(0, { damping: 16, stiffness: 200 });
      if (!target || !far) { drag.value = withSpring(0, { damping: 18, stiffness: 220 }); return; }
      busy.value = true;
      drag.value = withTiming(dir, { duration: 230 }, (done) => {
        if (!done) return;
        runOnJS(go)(target);
        fade.value = withDelay(90, withTiming(0, { duration: 280 }, () => {
          drag.value = 0; fade.value = 1; busy.value = false;
        }));
      });
    });
  return <View style={styles.shell}><Atmosphere plain>
    <FloatingDockInset.Provider value={dockBottom + 82}>
    <GestureDetector gesture={swipe}><View style={styles.shell} collapsable={false}>
    <Tabs backBehavior="initialRoute" screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: color.canvas }, animation: 'fade' }}
      screenListeners={{ focus: () => { void refreshLive(); } }}
      tabBar={({ state }) => typing && state.routes[state.index].name === 'ai' ? null :
        <View style={[styles.dockFrame, { bottom: dockBottom }]} pointerEvents="box-none" accessibilityRole="tablist">
        <Dock routes={state.routes.filter((route) => route.name in tabs)} active={state.routes[state.index].key} drag={pill} />
      </View>}>
      <Tabs.Screen name="live" />
      <Tabs.Screen name="map" />
      <Tabs.Screen name="crowd" />
      <Tabs.Screen name="ai" />
      <Tabs.Screen name="wallet" />
    </Tabs>
    <SwipeVeil drag={drag} fade={fade} prev={veilTarget(prev)} next={veilTarget(next)} />
    </View></GestureDetector>
    </FloatingDockInset.Provider>
    <ZonePickerSheet />
  </Atmosphere></View>;
}

const DOCK_PAD = 5, DOCK_GAP = 4;

/** The floating dock: a liquid accent pill slides (with a little spring) to the tab you pick. */
function Dock({ routes, active, drag }: { routes: { key: string; name: string }[]; active: string; drag: SharedValue<number> }) {
  const [width, setWidth] = useState(0);
  const index = Math.max(0, routes.findIndex((route) => route.key === active));
  const tabW = width ? (width - DOCK_PAD * 2 - DOCK_GAP * (routes.length - 1)) / routes.length : 0;
  const x = useSharedValue(0);
  const ready = useRef(false);
  useEffect(() => {
    if (!tabW) return;
    const target = index * (tabW + DOCK_GAP);
    if (!ready.current) { x.value = target; ready.current = true; return; }
    x.value = withSpring(target, { damping: 18, stiffness: 220, mass: 0.8 });
  }, [index, tabW, x]);
  // While swiping, the pill leans toward the next tab and stretches like a drop of liquid.
  const pill = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value - drag.value * (tabW + DOCK_GAP) * 0.55 }, { scaleX: 1 + Math.abs(drag.value) * 0.35 }],
  }));
  return <Glass style={styles.dock} intensity={60}>
    <View style={StyleSheet.absoluteFill} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} pointerEvents="none" />
    {tabW > 0 && <Animated.View pointerEvents="none" style={[styles.pill, { width: tabW }, pill]}>
      <LinearGradient colors={['#FFC4E1', color.accent, '#F27DB8']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
    </Animated.View>}
    {routes.map((route) => {
      const item = tabs[route.name];
      const selected = route.key === active;
      const tint = selected ? color.onAccent : color.textMuted;
      return <Pressable key={route.key} accessibilityRole="tab" accessibilityState={{ selected }} accessibilityLabel={item.label}
        style={styles.tab} onPress={() => { if (!selected) void Haptics.selectionAsync().catch(() => {}); router.navigate(item.href); }}>
        {({ pressed }) => <>
          {!selected && pressed && <LiquidFill pressed />}
          {route.name === 'ai' ? <Sparkle outline size={20} tint={tint} /> : <Icon name={item.icon} size={20} tint={tint} />}
          <Label variant="caption" tint={tint} style={[styles.label, selected && styles.labelOn]}>{item.label}</Label>
        </>}
      </Pressable>;
    })}
  </Glass>;
}

const styles = StyleSheet.create({
  shell: { flex: 1 },
  dockFrame: { position: 'absolute', alignSelf: 'center', left: 24, right: 24, zIndex: 4, alignItems: 'center' },
  // Night Poster dock: flat ink bar, the active tab is a solid accent block.
  dock: { width: '100%', maxWidth: 420, flexDirection: 'row', padding: DOCK_PAD, borderRadius: radius.lg,
    backgroundColor: '#140912EE', gap: DOCK_GAP },
  tab: { flex: 1, height: 52, borderRadius: radius.md, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center', gap: 3 },
  pill: { position: 'absolute', top: DOCK_PAD, left: DOCK_PAD, bottom: DOCK_PAD, borderRadius: radius.md, overflow: 'hidden',
    boxShadow: `0px 0px 18px ${color.accent}66` },
  label: { fontSize: 10.5, lineHeight: 14, letterSpacing: 0.3, textTransform: 'uppercase' },
  labelOn: { fontFamily: 'Inter_700' },
});
