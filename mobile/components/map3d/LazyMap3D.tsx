// The 3D map carries ~2.7 MB of embedded three.js, Draco and model data. Load it only when the user
// switches to 3D, so the app starts faster and uses less memory on phones that never open it.
import { lazy, Suspense } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { color, radius } from '../../theme/tokens';
import type { FestivalMap3DProps } from './coords';

const Map3D = lazy(() => import('./FestivalMap3D').then((module) => ({ default: module.FestivalMap3D })));

export function LazyFestivalMap3D(props: FestivalMap3DProps) {
  return <Suspense fallback={<View style={[styles.box, props.fill ? styles.fill : styles.card]}>
    <ActivityIndicator color={color.accent} size="large" />
  </View>}>
    <Map3D {...props} />
  </Suspense>;
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', backgroundColor: color.canvas },
  card: { aspectRatio: 0.8, borderWidth: 1, borderColor: '#FFEAF54A', borderRadius: radius.lg },
  fill: { flex: 1 },
});
