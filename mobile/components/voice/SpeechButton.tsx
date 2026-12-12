// On-device speech-to-text for the AI tab (Android's Google speech service, iOS Speech, the browser's
// Web Speech API on web). Words appear in the box while you speak; the question is sent when you stop.
// expo-speech-recognition is a native module: it exists in the APK / dev build, not in Expo Go, where
// the AI tab falls back to the Gemini voice recorder (VoiceRecorder.tsx).
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSession } from '../../stores/session';
import { color } from '../../theme/tokens';
import { glow, Icon, Springy } from '../ui/primitives';

type Module = {
  start: (options: Record<string, unknown>) => void;
  stop: () => void;
  abort: () => void;
  requestPermissionsAsync: () => Promise<{ granted: boolean }>;
  isRecognitionAvailable: () => boolean;
  addListener: (event: string, fn: (event: any) => void) => { remove: () => void }; // eslint-disable-line @typescript-eslint/no-explicit-any
};

let speech: Module | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  speech = require('expo-speech-recognition').ExpoSpeechRecognitionModule as Module;
  if (!speech.isRecognitionAvailable()) speech = null;
} catch {
  speech = null; // Expo Go or a browser without speech recognition.
}

const ERRORS: Record<string, string> = {
  'not-allowed': 'The microphone is blocked. Allow it for this app or site, then try again.',
  'service-not-allowed': 'Speech recognition is turned off on this device. Type your question instead.',
  'audio-capture': 'No microphone found.',
  network: 'Speech recognition needs internet. Type your question instead.',
  'language-not-supported': 'This language is not supported by the speech service on this device.',
  'no-speech': 'Did not catch anything. Tap the mic and speak.',
  busy: 'The microphone is busy in another app.',
};

/** True when this device can turn speech into text locally. */
export const speechAvailable = () => speech !== null;

export function SpeechButton({ language, disabled, onPartial, onFinal, onActive }: {
  language: 'ro' | 'en'; disabled: boolean;
  onPartial: (text: string) => void; onFinal: (text: string) => void; onActive: (active: boolean) => void;
}) {
  const [listening, setListening] = useState(false);
  const latest = useRef('');
  const active = useRef(false);
  // Listeners are registered once; read the newest callbacks through a ref so a finished question is sent
  // with the screen's current state, not the state from when the button first appeared.
  const callbacks = useRef({ onPartial, onFinal, onActive });
  callbacks.current = { onPartial, onFinal, onActive };
  const toast = useSession((state) => state.showToast);
  const pulse = useSharedValue(1);
  const ring = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }], opacity: 2 - pulse.value }));

  useEffect(() => {
    if (!speech) return;
    const subs = [
      speech.addListener('result', (event) => {
        const text = event.results?.[0]?.transcript ?? '';
        latest.current = text;
        callbacks.current.onPartial(text);
        if (event.isFinal) finish();
      }),
      speech.addListener('end', () => finish()),
      speech.addListener('error', (event) => {
        const message = ERRORS[event.error as string];
        if (message) toast(message);
        else if (event.error !== 'aborted') toast('Could not hear that. Try again or type.');
        latest.current = '';
        stopUi();
      }),
    ];
    return () => { subs.forEach((sub) => sub.remove()); speech?.abort(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function stopUi() {
    active.current = false;
    setListening(false); callbacks.current.onActive(false);
    pulse.value = withTiming(1, { duration: 150 });
  }
  function finish() {
    if (!active.current) return;
    const text = latest.current.trim();
    latest.current = '';
    stopUi();
    if (text) callbacks.current.onFinal(text);
    else toast('Did not catch anything. Tap the mic and speak.');
  }

  async function toggle() {
    if (!speech || disabled) return;
    if (listening) { speech.stop(); return; }
    const { granted } = await speech.requestPermissionsAsync();
    if (!granted) { toast('Allow the microphone to ask by voice.'); return; }
    latest.current = '';
    active.current = true;
    try {
      speech.start({ lang: language === 'ro' ? 'ro-RO' : 'en-US', interimResults: true, continuous: false, maxAlternatives: 1,
      contextualStrings: ['NIBIRU', 'Beach Please', 'shaorma', 'mici', 'Burgerini', 'KFC', 'Nibiru Arena', 'Central Stage'] });
    } catch {
      active.current = false;
      toast('Voice input is not available here. Type your question.');
      return;
    }
    setListening(true); callbacks.current.onActive(true);
    pulse.value = withRepeat(withSequence(withTiming(1.35, { duration: 700 }), withTiming(1, { duration: 0 })), -1, false);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }

  return <View>
    {listening && <Animated.View pointerEvents="none" style={[styles.ring, ring]} />}
    <Springy accessibilityRole="button" accessibilityLabel={listening ? 'Stop listening and send' : 'Ask by voice'}
      disabled={disabled} onPress={() => void toggle()} scaleTo={0.9}
      style={[styles.button, listening ? styles.live : glow(color.accent, 'strong'), disabled && { opacity: 0.5 }]}>
      <Icon name={listening ? 'square' : 'mic'} tint={color.onAccent} size={22} />
    </Springy>
  </View>;
}

const styles = StyleSheet.create({
  button: { width: 56, height: 56, borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: color.accent },
  live: { backgroundColor: color.crimson },
  ring: { position: 'absolute', left: 0, top: 0, width: 56, height: 56, borderRadius: 8, borderWidth: 2, borderColor: color.crimson },
});
