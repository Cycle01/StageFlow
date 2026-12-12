import { router, Tabs } from 'expo-router';
import { useEffect, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Atmosphere } from '../../components/ui/Atmosphere';
import { ZonePickerSheet } from '../../components/ui/Header';
import { FloatingDockInset, Glass, Icon, Label, LiquidFill, Sparkle, type IconName } from '../../components/ui/primitives';
import { refreshLive } from '../../services/sync';
import { color, radius } from '../../theme/tokens';

const tabs: Record<string, { label: string; icon: IconName; href: '/live' | '/map' | '/ai' | '/wallet' }> = {
  live: { label: 'Live', icon: 'activity', href: '/live' },
  map: { label: 'Map', icon: 'map', href: '/map' },
  ai: { label: 'AI', icon: 'zap', href: '/ai' },
  wallet: { label: 'Wallet', icon: 'credit-card', href: '/wallet' },
};

export const unstable_settings = { anchor: 'live' };

export default function TabsLayout() {
  const { bottom } = useSafeAreaInsets();
  const dockBottom = Math.max(16, bottom);
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return <View style={styles.shell}><Atmosphere plain>
    <FloatingDockInset.Provider value={dockBottom + 82}>
    <Tabs backBehavior="initialRoute" screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: color.canvas } }}
      screenListeners={{ focus: () => { void refreshLive(); } }}
      tabBar={({ state }) => typing && state.routes[state.index].name === 'ai' ? null :
        <View style={[styles.dockFrame, { bottom: dockBottom }]} pointerEvents="box-none" accessibilityRole="tablist">
        <Glass style={styles.dock} intensity={60}>
        {state.routes.filter((route) => route.name in tabs).map((route) => {
          const item = tabs[route.name];
          const selected = state.routes[state.index].key === route.key;
          const tint = selected ? color.onAccent : color.textMuted;
          return <Pressable key={route.key} accessibilityRole="tab" accessibilityState={{ selected }} accessibilityLabel={item.label}
            style={[styles.tab, selected && styles.tabSelected]}
            onPress={() => router.navigate(item.href)}>
            {({ pressed }) => <>
              {!selected && pressed && <LiquidFill pressed />}
              {route.name === 'ai' ? <Sparkle outline size={20} tint={tint} /> : <Icon name={item.icon} size={20} tint={tint} />}
              <Label variant="caption" tint={tint} style={[styles.label, selected && styles.labelOn]}>{item.label}</Label>
            </>}
          </Pressable>;
        })}
        </Glass>
      </View>}>
      <Tabs.Screen name="live" />
      <Tabs.Screen name="map" />
      <Tabs.Screen name="ai" />
      <Tabs.Screen name="wallet" />
    </Tabs>
    </FloatingDockInset.Provider>
    <ZonePickerSheet />
  </Atmosphere></View>;
}

const styles = StyleSheet.create({
  shell: { flex: 1 },
  dockFrame: { position: 'absolute', alignSelf: 'center', left: 24, right: 24, zIndex: 4, alignItems: 'center' },
  // Night Poster dock: flat ink bar, the active tab is a solid accent block.
  dock: { width: '100%', maxWidth: 380, flexDirection: 'row', padding: 5, borderRadius: radius.lg,
    backgroundColor: '#140912EE', gap: 4 },
  tab: { flex: 1, height: 52, borderRadius: radius.md, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center', gap: 3 },
  tabSelected: { backgroundColor: color.accent },
  label: { fontSize: 11.5, lineHeight: 15, letterSpacing: 0.4, textTransform: 'uppercase' },
  labelOn: { fontFamily: 'Inter_700' },
});
