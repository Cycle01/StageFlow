// Artist picture: the official press photo (data/artistProfiles.ts), or the "upcoming artist" placeholder when
// there is none, with a soft dark fade at the bottom so names and badges laid over it stay readable.
import { LinearGradient } from 'expo-linear-gradient';
import { artistPhoto } from '../../data/artistProfiles';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

const UPCOMING = require('../../assets/artists/upcoming.webp');

export function ArtistArt({ id, name, style }: { id: string; name: string; style?: StyleProp<ViewStyle> }) {
  const photo = artistPhoto(id);
  return <View style={[styles.box, style]} accessibilityLabel={photo ? name : `${name}, photo coming soon`} accessibilityRole="image">
    <Image source={photo ?? UPCOMING} style={styles.fill} resizeMode="cover" fadeDuration={200} />
    <LinearGradient colors={['#110A1000', '#110A10CC']} locations={[0.45, 1]} style={styles.fill} pointerEvents="none" />
  </View>;
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden', backgroundColor: '#0B0608' },
  // Explicit size: absoluteFill alone leaves web images at their own size.
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
});
