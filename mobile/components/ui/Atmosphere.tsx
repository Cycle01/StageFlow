import { BlurTargetView, BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { usePathname } from 'expo-router';
import { createContext, useContext, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Platform, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { useSession } from '../../stores/session';
import { color } from '../../theme/tokens';
import { Backdrop, backdropFor, type BackdropVariant } from './Backdrop';

export type GlassTarget = RefObject<ComponentRef<typeof View> | null>;

const BackdropTarget = createContext<GlassTarget | undefined>(undefined);

export const festivalPhoto: ImageSourcePropType = require('../../assets/litoral-blue-hour.jpg');

export function Atmosphere({ children, variant, plain }: { children: ReactNode; variant?: BackdropVariant; plain?: boolean }) {
  const target = useRef<ComponentRef<typeof View>>(null);
  const path = usePathname();
  // Lock the section to the route this screen mounted on (tabs stay mounted while others are shown).
  const [section] = useState(() => backdropFor(path));
  const emergency = useSession((state) => state.emergency);
  return <BackdropTarget.Provider value={target}>
    <BlurTargetView ref={target} style={StyleSheet.absoluteFill} pointerEvents="none">
      {plain
        ? <LinearGradient colors={['#2A1526', '#1B0C18', color.canvas]} locations={[0, 0.46, 1]}
          start={{ x: 0.12, y: 0 }} end={{ x: 0.67, y: 1 }} style={StyleSheet.absoluteFill} />
        : <Backdrop variant={emergency ? 'alert' : variant ?? section} />}
    </BlurTargetView>
    {children}
  </BackdropTarget.Provider>;
}

export function Frost({ target, blend = 'glass', intensity = 42, corner }: {
  target?: GlassTarget; blend?: 'glass' | 'photo' | 'sheet'; intensity?: number; corner?: number;
}) {
  const background = useContext(BackdropTarget);
  // Android blurs by re-rendering its target every frame; behind an animated backdrop that is too costly
  // (S22 stutter), so there the glass is a translucent tint over the moving background instead.
  const blurTarget = target ?? (blend === 'sheet' || Platform.OS === 'android' ? undefined : background);
  const wash = blend === 'sheet' ? '#22101FEE' : blend === 'photo' ? '#1E0E1B50' : '#22101FA3';
  const clip = corner === undefined ? undefined : { borderRadius: corner, overflow: 'hidden' as const };
  return <View style={[StyleSheet.absoluteFill, clip]} pointerEvents="none">
    <BlurView intensity={intensity} tint="dark" blurTarget={blurTarget}
      blurMethod={blurTarget ? 'dimezisBlurViewSdk31Plus' : 'none'} style={[StyleSheet.absoluteFill, clip]} />
    <View style={[StyleSheet.absoluteFill, clip, { backgroundColor: wash }]} />
  </View>;
}
