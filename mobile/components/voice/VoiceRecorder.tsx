import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { File } from 'expo-file-system';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, AppState, Pressable, StyleSheet, View } from 'react-native';
import { useSession } from '../../stores/session';
import { color } from '../../theme/tokens';
import { Icon } from '../ui/primitives';

type Phase = 'idle' | 'permission' | 'recording' | 'uploading';

function Waveform() {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const motion = Animated.loop(Animated.sequence([1, 0].map(toValue =>
      Animated.timing(pulse, { toValue, duration: 320, useNativeDriver: true }))));
    motion.start();
    return () => motion.stop();
  }, [pulse]);
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
    {[12, 21, 26, 19, 12].map((height, i) => <Animated.View key={i} style={{
      backgroundColor: color.onAccent, width: 3, borderRadius: 2, height,
      transform: [{ scaleY: pulse.interpolate({ inputRange: [0, 1], outputRange: i % 2 ? [1, 0.4] : [0.4, 1] }) }],
    }} />)}
  </View>;
}
interface Props {
  disabled: boolean;
  onActive: (active: boolean) => void;
  onClip: (uri: string) => Promise<void>;
}

export function VoiceRecorder({ disabled, onActive, onClip }: Props) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [phase, setPhase] = useState<Phase>('idle');
  const current = useRef<Phase>('idle');
  const mounted = useRef(false);
  const held = useRef(false);
  const start = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toast = useSession(s => s.showToast);
  const change = (next: Phase) => {
    current.current = next;
    if (mounted.current) {
      setPhase(next);
      onActive(next !== 'idle');
    }
  };

  function reset() {
    held.current = false;
    if (timer.current) clearTimeout(timer.current);
    change('idle');
    void setAudioModeAsync({ allowsRecording: false }).catch(() => {});
  }

  async function safeCall(run: () => Promise<void>) {
    if (!mounted.current) return;
    try {
      await run();
    } catch {
      reset();
      if (mounted.current) toast('Voice unavailable — type or tap a prompt.');
    }
  }

  function finish(discard = false) {
    held.current = false;
    if (current.current !== 'recording') return;
    if (timer.current) clearTimeout(timer.current);
    const duration = Date.now() - start.current;
    change('uploading');
    void safeCall(async () => {
      await recorder.stop();
      if (!mounted.current) return;
      const uri = recorder.uri;
      if (!uri) throw new Error('No audio');
      try {
        if (!discard && duration >= 600) await onClip(uri);
      } finally {
        try { new File(uri).delete(); } catch { /* Temporary file already removed. */ }
        reset();
      }
    });
  }

  function begin() {
    if (disabled || current.current !== 'idle') return;
    held.current = true;
    change('permission');
    void safeCall(async () => {
      const { granted } = await AudioModule.requestRecordingPermissionsAsync();
      if (!mounted.current) return;
      if (!granted) throw new Error('Permission denied');
      if (!held.current) { reset(); toast('Hold the microphone to record.'); return; }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      if (!mounted.current || !held.current) { reset(); return; }
      await recorder.prepareToRecordAsync();
      if (!mounted.current) return;
      recorder.record();
      start.current = Date.now();
      change('recording');
      if (!held.current) finish(true);
      else timer.current = setTimeout(() => finish(), 15000);
    });
  }

  useEffect(() => {
    mounted.current = true;
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active' && current.current === 'recording') finish(true);
    });
    return () => {
      mounted.current = false;
      held.current = false;
      sub.remove();
      if (timer.current) clearTimeout(timer.current);
      onActive(false);
      if (current.current !== 'idle') void setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    };
  }, []);

  return <Pressable accessibilityRole="button" accessibilityLabel="Hold to talk"
    accessibilityHint="Release to send a voice question, up to 15 seconds"
    disabled={disabled || phase === 'uploading'} onPressIn={begin} onPressOut={() => finish()}
    style={[styles.button, phase === 'recording' && { backgroundColor: color.crimson }, disabled && { opacity: 0.5 }]}>
    {phase === 'permission' || phase === 'uploading'
      ? <ActivityIndicator color={color.onAccent} />
      : phase === 'recording' ? <Waveform /> : <Icon name="mic" tint={color.onAccent} size={22} />}
  </Pressable>;
}

const styles = StyleSheet.create({
  button: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: color.accent },
});
