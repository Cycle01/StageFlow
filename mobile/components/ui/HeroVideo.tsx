// Live header backdrop: a 15 s montage cut from the official Beach, Please! aftermovies.
// Every app start picks one at random; when it ends the next random clip (never the same one twice in a row)
// fades in. The festival photo always sits underneath: it is what you see offline, while a clip loads,
// with Reduce Motion on, or if video playback fails.
import { useIsFocused } from 'expo-router';
import { useVideoPlayer, VideoView, type VideoSource } from 'expo-video';
import { memo, useEffect, useRef, useState } from 'react';
import { Image, Platform, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSession } from '../../stores/session';

const CLIPS: VideoSource[] = [
  require('../../assets/video/aftermovie-1.mp4'),
  require('../../assets/video/aftermovie-2.mp4'),
  require('../../assets/video/aftermovie-3.mp4'),
  require('../../assets/video/aftermovie-4.mp4'),
];

// Chosen once per app start (module scope), so moving between tabs does not reshuffle it.
let current = Math.floor(Math.random() * CLIPS.length);
function nextClip() {
  const step = 1 + Math.floor(Math.random() * (CLIPS.length - 1));
  current = (current + step) % CLIPS.length;
  return CLIPS[current];
}

export const HeroVideo = memo(function HeroVideo({ poster }: { poster: ImageSourcePropType }) {
  const offline = useSession((state) => state.offlineForced || state.networkDown);
  const reduced = useReducedMotion();
  const [failed, setFailed] = useState(false);
  const play = !offline && !reduced && !failed;
  return <View style={StyleSheet.absoluteFill}>
    <Image source={poster} style={styles.fill} resizeMode="cover" accessibilityIgnoresInvertColors />
    {play && <Clip onError={() => setFailed(true)} />}
  </View>;
});

function Clip({ onError }: { onError: () => void }) {
  const focused = useIsFocused();
  const opacity = useSharedValue(0);
  const shown = useRef(false);
  const player = useVideoPlayer(CLIPS[current], (p) => {
    p.loop = false;
    p.muted = true;
    p.audioMixingMode = 'mixWithOthers';
    p.play();
  });

  useEffect(() => {
    const playing = player.addListener('playingChange', ({ isPlaying }) => {
      if (isPlaying && !shown.current) {
        shown.current = true;
        opacity.value = withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) });
      }
    });
    const ended = player.addListener('playToEnd', () => {
      player.replace(nextClip());
      player.play();
    });
    const status = player.addListener('statusChange', ({ status }) => { if (status === 'error') onError(); });
    return () => { playing.remove(); ended.remove(); status.remove(); };
  }, [player, opacity, onError]);

  // Pause while another tab is in front: no decoding nobody sees.
  useEffect(() => {
    try { if (focused) player.play(); else player.pause(); } catch { /* player already released */ }
  }, [focused, player]);

  // Web on iPhone: Low Power Mode can still refuse a muted autoplay. Start the clip on the first touch instead,
  // so the header never stays a still photo once the user interacts with the page.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || !focused) return;
    const kick = () => {
      try { if (!player.playing) player.play(); } catch { /* player already released */ }
    };
    document.addEventListener('touchstart', kick, { once: true, passive: true });
    document.addEventListener('pointerdown', kick, { once: true });
    return () => {
      document.removeEventListener('touchstart', kick);
      document.removeEventListener('pointerdown', kick);
    };
  }, [focused, player]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  // playsInline (web only): without it iPhone Safari blocks the muted autoplay and opens any playback full screen.
  return <Animated.View style={[styles.fill, style]} pointerEvents="none">
    <VideoView player={player} style={styles.fill} contentFit="cover" nativeControls={false}
      allowsPictureInPicture={false} accessible={false} playsInline />
  </Animated.View>;
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
});
