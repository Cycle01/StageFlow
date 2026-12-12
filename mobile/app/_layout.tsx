import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Anton_400Regular } from '@expo-google-fonts/anton/400Regular';
import { useFonts } from 'expo-font';
import * as ScreenOrientation from 'expo-screen-orientation';
import { useEffect } from 'react';
import { DarkTheme, router, Stack, ThemeProvider, usePathname } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Glass, Label } from '../components/ui/primitives';
import { Atmosphere } from '../components/ui/Atmosphere';
import { StackHeader } from '../components/ui/Header';
import { useFestivalSync } from '../services/sync';
import { useCrowdQueue } from '../services/foodDirectory';
import { useSession } from '../stores/session';
import { color, radius } from '../theme/tokens';

export const unstable_settings = { anchor: '(tabs)' };
const navigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors, background: 'transparent', border: color.hairline,
    card: color.surface, primary: color.accent, text: color.text,
  },
};

function Toast() {
  const message = useSession((state) => state.toast);
  const { bottom } = useSafeAreaInsets();
  if (!message) return null;
  return <View pointerEvents="none" style={[styles.toast, { bottom: 91 + bottom }]} accessibilityLiveRegion="polite">
    <Glass style={styles.toastBody}><Label variant="caption">{message}</Label></Glass>
  </View>;
}

export default function RootLayout() {
  const { width } = useWindowDimensions();
  const [loaded, fontError] = useFonts({
    Inter_400: Inter_400Regular, Inter_500: Inter_500Medium, Inter_600: Inter_600SemiBold,
    Inter_700: Inter_700Bold, Anton_400: Anton_400Regular,
  });
  useFestivalSync();
  useEffect(() => { void useCrowdQueue.getState().load(); }, []);
  // The full-screen map is landscape: let it use the whole screen instead of the 540 px phone column.
  const pathname = usePathname();
  const framed = width > 540 && pathname !== '/map-fullscreen';
  // The app is portrait; only the full-screen map unlocks landscape (app.json orientation is "default" for that).
  useEffect(() => {
    if (Platform.OS !== 'web') void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
  }, []);
  return <GestureHandlerRootView style={styles.background}>
    <StatusBar style="light" />
    {framed && <LinearGradient colors={['#2A1526', '#0E070D', '#1B0C18']}
      start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} pointerEvents="none" style={StyleSheet.absoluteFill} />}
    <View style={[styles.app, framed ? styles.desktop : styles.unframed]}>
      <Atmosphere plain>{(loaded || fontError) && <ThemeProvider value={navigationTheme}>
        <Stack screenOptions={{
          header: ({ options, navigation, back }) => <StackHeader title={options.title ?? 'StageFlow'}
            onBack={() => back ? navigation.goBack() : router.replace('/live')} />,
          headerTransparent: true,
          contentStyle: { backgroundColor: color.canvas },
        }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="settings" options={{ title: 'Settings' }} />
          <Stack.Screen name="food/index" options={{ title: 'Food Court' }} />
          <Stack.Screen name="food/[vendorId]" options={{ title: 'Stand menu' }} />
          <Stack.Screen name="news" options={{ title: 'Festival news' }} />
          <Stack.Screen name="transport" options={{ title: 'Transport' }} />
          <Stack.Screen name="lineup" options={{ title: 'Line-up' }} />
          <Stack.Screen name="emergency" options={{ title: 'Emergency' }} />
          <Stack.Screen name="queues" options={{ title: 'Queue report' }} />
          <Stack.Screen name="map-fullscreen" options={{ headerShown: false, animation: 'fade' }} />
        </Stack>
        <Toast />
      </ThemeProvider>}</Atmosphere>
    </View>
  </GestureHandlerRootView>;
}

const styles = StyleSheet.create({
  background: { flex: 1, backgroundColor: color.canvas, alignItems: 'center' },
  app: { flex: 1, width: '100%', maxWidth: 540, backgroundColor: color.canvas },
  desktop: { borderLeftWidth: 1, borderRightWidth: 1, borderColor: color.hairline },
  unframed: { maxWidth: '100%' },
  toast: { position: 'absolute', alignSelf: 'center', maxWidth: '90%', zIndex: 10 },
  toastBody: { paddingHorizontal: 17, paddingVertical: 11, borderRadius: radius.pill },
});
