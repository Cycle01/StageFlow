import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { useFonts } from 'expo-font';
import { DarkTheme, router, Stack, ThemeProvider } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Glass, Label } from '../components/ui/primitives';
import { Atmosphere } from '../components/ui/Atmosphere';
import { StackHeader } from '../components/ui/Header';
import { useFestivalSync } from '../services/sync';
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
    Inter_700: Inter_700Bold,
  });
  useFestivalSync();
  return <GestureHandlerRootView style={styles.background}>
    <StatusBar style="light" />
    {width > 540 && <LinearGradient colors={['#2A1526', '#0E070D', '#1B0C18']}
      start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} pointerEvents="none" style={StyleSheet.absoluteFill} />}
    <View style={[styles.app, width > 540 && styles.desktop]}>
      <Atmosphere>{(loaded || fontError) && <ThemeProvider value={navigationTheme}>
        <Stack screenOptions={{
          header: ({ options, navigation, back }) => <StackHeader title={options.title ?? 'StageFlow'}
            onBack={() => back ? navigation.goBack() : router.replace('/live')} />,
          contentStyle: { backgroundColor: color.canvas },
        }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="settings" options={{ title: 'Settings' }} />
          <Stack.Screen name="food/index" options={{ title: 'Food Court' }} />
          <Stack.Screen name="food/[vendorId]" options={{ title: 'Stand menu' }} />
          <Stack.Screen name="news" options={{ title: 'Festival news' }} />
          <Stack.Screen name="transport" options={{ title: 'Transport' }} />
          <Stack.Screen name="emergency" options={{ title: 'Emergency' }} />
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
  toast: { position: 'absolute', alignSelf: 'center', maxWidth: '90%', zIndex: 10 },
  toastBody: { paddingHorizontal: 17, paddingVertical: 11, borderRadius: radius.pill },
});
