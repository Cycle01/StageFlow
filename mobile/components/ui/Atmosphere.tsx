import { BlurTargetView, BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { createContext, useContext, useRef, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { color } from '../../theme/tokens';

export type GlassTarget = RefObject<ComponentRef<typeof View> | null>;

const BackdropTarget = createContext<GlassTarget | undefined>(undefined);

export const festivalPhoto: ImageSourcePropType = require('../../assets/litoral-blue-hour.jpg');

export function Atmosphere({ children }: { children: ReactNode }) {
  const target = useRef<ComponentRef<typeof View>>(null);
  return <BackdropTarget.Provider value={target}>
    <BlurTargetView ref={target} style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={['#2A1526', '#1B0C18', color.canvas]} locations={[0, 0.46, 1]}
        start={{ x: 0.12, y: 0 }} end={{ x: 0.67, y: 1 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['#4A214099', '#FF9ACB14', '#FF9ACB00']} locations={[0, 0.28, 0.88]}
        start={{ x: 1, y: 0 }} end={{ x: 0.2, y: 0.65 }} style={StyleSheet.absoluteFill} />
    </BlurTargetView>
    {children}
  </BackdropTarget.Provider>;
}

export function Frost({ target, blend = 'glass', intensity = 42, corner }: {
  target?: GlassTarget; blend?: 'glass' | 'photo' | 'sheet'; intensity?: number; corner?: number;
}) {
  const background = useContext(BackdropTarget);
  const blurTarget = target ?? (blend === 'sheet' ? undefined : background);
  const wash = blend === 'sheet' ? '#22101FEE' : blend === 'photo' ? '#1E0E1B50' : '#22101FA3';
  const clip = corner === undefined ? undefined : { borderRadius: corner, overflow: 'hidden' as const };
  return <View style={[StyleSheet.absoluteFill, clip]} pointerEvents="none">
    <BlurView intensity={intensity} tint="dark" blurTarget={blurTarget}
      blurMethod={blurTarget ? 'dimezisBlurViewSdk31Plus' : 'none'} style={[StyleSheet.absoluteFill, clip]} />
    <View style={[StyleSheet.absoluteFill, clip, { backgroundColor: wash }]} />
  </View>;
}
