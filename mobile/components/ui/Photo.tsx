// One photo component for the whole app.
// Android does not clip an <Image> to per-corner radii and shows nothing when a remote photo fails,
// so the photo sits in a clipped box with a fixed shape and falls back to a soft placeholder.
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useState } from 'react';
import { Image, StyleSheet, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from 'react-native';
import { color, radius as radii } from '../../theme/tokens';

interface PhotoProps {
  source: ImageSourcePropType | string | null | undefined;
  aspectRatio?: number;
  height?: number;
  radius?: number;
  /** Round only the top corners (cards whose body continues below the photo). */
  topOnly?: boolean;
  label?: string;
  style?: StyleProp<ViewStyle>;
}

export const Photo = memo(function Photo({ source, aspectRatio, height, radius = radii.lg, topOnly, label, style }: PhotoProps) {
  const [failed, setFailed] = useState(false);
  const resolved = typeof source === 'string' ? { uri: source } : source;
  const corners = topOnly
    ? { borderTopLeftRadius: radius, borderTopRightRadius: radius }
    : { borderRadius: radius };
  return <View style={[styles.box, corners, height != null ? { height } : { aspectRatio: aspectRatio ?? 4 / 3 }, style]}
    accessible={!!label} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label}>
    <LinearGradient colors={['#2A1424', '#140A12']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
    {resolved && !failed
      ? <Image source={resolved} style={styles.image} resizeMode="cover" fadeDuration={150}
        onError={() => setFailed(true)} accessibilityIgnoresInvertColors />
      : <View style={styles.fallback}><Feather name="image" size={26} color={color.textMuted} /></View>}
  </View>;
});

const styles = StyleSheet.create({
  box: { width: '100%', overflow: 'hidden', backgroundColor: color.surface },
  // Explicit size: on web a bundled image carries its own pixel size, which beats absoluteFill's
  // left/right/top/bottom and showed posters zoomed in and cropped to their top-left corner.
  image: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  fallback: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
});
