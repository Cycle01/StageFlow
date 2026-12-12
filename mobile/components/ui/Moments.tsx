// "Festival moments": two rows of official NIBIRU / Beach, Please! photos drifting in opposite directions.
// Each row is drawn twice side by side and slides by exactly one copy, so the loop is seamless.
// Still (and scrollable) with Reduce Motion.
import { memo, useEffect } from 'react';
import { Image, Linking, Pressable, ScrollView, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { color, radius } from '../../theme/tokens';
import { Icon, Label } from './primitives';

export const PHOTO_FINDER_URL = 'https://poze.nibiru.net/';

const PHOTOS: ImageSourcePropType[] = [
  require('../../assets/moments/m01.webp'), require('../../assets/moments/m02.webp'), require('../../assets/moments/m03.webp'),
  require('../../assets/moments/m04.webp'), require('../../assets/moments/m05.webp'), require('../../assets/moments/m06.webp'),
  require('../../assets/moments/m07.webp'), require('../../assets/moments/m08.webp'), require('../../assets/moments/m09.webp'),
  require('../../assets/moments/m10.webp'), require('../../assets/moments/m11.webp'), require('../../assets/moments/m12.webp'),
  require('../../assets/moments/m13.webp'), require('../../assets/moments/m14.webp'), require('../../assets/moments/m15.webp'),
  require('../../assets/moments/m16.webp'), require('../../assets/moments/m17.webp'), require('../../assets/moments/m18.webp'),
  require('../../assets/moments/m19.webp'), require('../../assets/moments/m20.webp'), require('../../assets/moments/m21.webp'),
  require('../../assets/moments/m22.webp'),
];
const TILE = 112, GAP = 8;

function Row({ photos, reverse, speed }: { photos: ImageSourcePropType[]; reverse?: boolean; speed: number }) {
  const reduced = useReducedMotion();
  const span = photos.length * (TILE + GAP);
  const x = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    x.value = 0;
    x.value = withRepeat(withTiming(1, { duration: span * speed, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(x);
  }, [reduced, span, speed, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: reverse ? (x.value - 1) * span : -x.value * span }] }));
  const tiles = (copy: number) => photos.map((photo, i) => <View key={`${copy}-${i}`} style={styles.tile}>
    <Image source={photo} style={styles.image} resizeMode="cover" accessibilityIgnoresInvertColors />
  </View>);
  if (reduced) return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: GAP }}>{tiles(0)}</ScrollView>;
  return <View style={styles.clip}>
    <Animated.View style={[styles.row, { width: span * 2 }, style]}>{tiles(0)}{tiles(1)}</Animated.View>
  </View>;
}

export const Moments = memo(function Moments() {
  const half = Math.ceil(PHOTOS.length / 2);
  return <View style={{ gap: 12 }}>
    <View style={styles.wrap} accessibilityRole="image" accessibilityLabel="Photos from past NIBIRU and Beach, Please! festivals">
      <Row photos={PHOTOS.slice(0, half)} speed={34} />
      <Row photos={PHOTOS.slice(half)} speed={40} reverse />
    </View>
    <Pressable accessibilityRole="link" accessibilityLabel="Find yourself in the official festival photos at poze.nibiru.net"
      onPress={() => void Linking.openURL(PHOTO_FINDER_URL).catch(() => {})} style={styles.note}>
      <Icon name="camera" size={16} tint={color.accent2} />
      <Label variant="caption" tint={color.textMuted} style={{ flex: 1 }}>
        Were you at the festival? You might be in the official photos. Find yourself at{' '}
        <Label variant="caption" tint={color.accent2}>poze.nibiru.net</Label>
      </Label>
      <Icon name="arrow-up-right" size={16} tint={color.accent2} />
    </Pressable>
  </View>;
});

const styles = StyleSheet.create({
  wrap: { gap: GAP, marginHorizontal: -24 },
  clip: { overflow: 'hidden' },
  row: { flexDirection: 'row', gap: GAP },
  tile: { width: TILE, height: TILE, borderRadius: radius.md, overflow: 'hidden', backgroundColor: '#1E0E1B',
    borderWidth: 1, borderColor: '#FFC4E12E' },
  image: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
});
