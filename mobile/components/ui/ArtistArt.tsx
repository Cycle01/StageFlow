// Generated poster art for an artist: a duotone gradient in the app palette, two stage-light beams,
// the artist's initial in huge condensed type and a halftone screen. Deterministic per artist id.
// Placeholder until the organizer CDN serves rights-cleared artist photos (see docs/tasks/DAVID_infra_data.md).
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Pattern, Polygon, Rect, Stop, Text as SvgText } from 'react-native-svg';

const PALETTES: [string, string][] = [
  ['#FF9ACB', '#3B0F33'], ['#FF7A72', '#2A0A1F'], ['#8EDBF5', '#1E1240'], ['#FFC266', '#3A1424'],
  ['#7FE6D4', '#122A33'], ['#B4669F', '#160A1E'], ['#FFC4E1', '#4A1640'],
];

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function ArtistArt({ id, name, style }: { id: string; name: string; style?: StyleProp<ViewStyle> }) {
  const h = hash(id);
  const [a, b] = PALETTES[h % PALETTES.length];
  const tilt = (h >> 3) % 30;
  const initial = name.replace(/^(DJ|MC)\s+/i, '').trim().charAt(0).toUpperCase();
  const gid = `g${h}`, pid = `p${h}`;
  return <View style={[styles.box, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Svg width="100%" height="100%" viewBox="0 0 100 125" preserveAspectRatio="xMidYMid slice">
      <Defs>
        <LinearGradient id={gid} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={a} /><Stop offset="1" stopColor={b} /></LinearGradient>
        <Pattern id={pid} width="4" height="4" patternUnits="userSpaceOnUse"><Circle cx="2" cy="2" r="0.8" fill="#110A10" opacity={0.35} /></Pattern>
      </Defs>
      <Rect width="100" height="125" fill={`url(#${gid})`} />
      <Polygon points={`${18 + tilt},0 ${30 + tilt},0 62,125 36,125`} fill="#FFFFFF" opacity={0.14} />
      <Polygon points={`${70 - tilt / 2},0 ${78 - tilt / 2},0 50,125 34,125`} fill="#FFFFFF" opacity={0.1} />
      <SvgText x="98" y="128" textAnchor="end" fontFamily="Anton_400" fontSize="128" fill="#110A10" opacity={0.5}>{initial}</SvgText>
      {Array.from({ length: 7 }, (_, i) => <Circle key={i} cx={7 + i * 14.5} cy={123} r={6 + (i % 3) * 1.6} fill="#110A10" opacity={0.85} />)}
      <Rect width="100" height="125" fill={`url(#${pid})`} />
    </Svg>
  </View>;
}

const styles = StyleSheet.create({ box: { overflow: 'hidden', backgroundColor: '#2A1526' } });
