// Artist picture. Until the organizer serves rights-cleared artist photos (see docs/tasks/DAVID_infra_data.md),
// every artist shows the team's "upcoming artist" placeholder photo, with a soft dark fade at the bottom
// so names and badges laid over it stay readable.
import { LinearGradient } from 'expo-linear-gradient';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

const UPCOMING = require('../../assets/artists/upcoming.webp');

export function ArtistArt({ name, style }: { id: string; name: string; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.box, style]} accessibilityLabel={`${name}, photo coming soon`} accessibilityRole="image">
    <Image source={UPCOMING} style={styles.fill} resizeMode="cover" />
    <LinearGradient colors={['#110A1000', '#110A10CC']} locations={[0.45, 1]} style={styles.fill} pointerEvents="none" />
  </View>;
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden', backgroundColor: '#0B0608' },
  // Explicit size: absoluteFill alone leaves web images at their own size.
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
});
