// Our own badge for a food brand: its vibe colours, the category emoji and short letters.
// Deliberately not the brand's trademark logo (those need the brand's permission).
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';
import { FOOD_CATEGORIES, type FoodBrand } from '../../services/foodDirectory';
import { glow } from './primitives';

export function BrandBadge({ brand, size = 52 }: { brand: FoodBrand; size?: number }) {
  const [bg, ink] = brand.palette;
  const letters = brand.badge.length > 3 ? size * 0.24 : size * 0.3;
  return <View style={[styles.box, { width: size, height: size, borderRadius: size * 0.28 }, glow(bg)]}
    accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <LinearGradient colors={[bg, ink]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
    <View style={[styles.shine, { borderRadius: size * 0.28 }]} />
    <Text style={{ fontSize: size * 0.32, lineHeight: size * 0.4 }}>{FOOD_CATEGORIES[brand.category].emoji}</Text>
    <Text numberOfLines={1} style={[styles.letters, { fontSize: letters, lineHeight: letters * 1.15 }]}>{brand.badge}</Text>
  </View>;
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#FFFFFF40' },
  shine: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderTopWidth: 1, borderColor: '#FFFFFF66' },
  letters: { fontFamily: 'Anton_400', color: '#FFFFFF', letterSpacing: 0.5, marginTop: -2 },
});
