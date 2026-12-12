import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { color, radius } from '../../theme/tokens';
import { Glass, Icon, Label, LiquidFill } from '../ui/primitives';
import {
  buildOverlayState,
  gridToWorld,
  LOAD_TIMEOUT_MS,
  type FestivalMap3DProps,
} from './coords';
import { mountMap3DEngine, type Map3DController } from './sceneEngine';

export function FestivalMap3D({
  data,
  zoneId,
  highlightStages,
  route,
  onSelect,
  focus,
  onFallback,
  emergency = null,
  fill,
  onFullscreen,
  fullscreenIcon = 'maximize-2',
}: FestivalMap3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<Map3DController | null>(null);
  const onSelectRef = useRef(onSelect);
  const onFallbackRef = useRef(onFallback);
  onSelectRef.current = onSelect;
  onFallbackRef.current = onFallback;

  const [ready, setReady] = useState(false);

  const overlayState = useMemo(
    () => buildOverlayState(data, zoneId, highlightStages, route, emergency),
    [data, zoneId, highlightStages, route, emergency],
  );
  const latestOverlayRef = useRef(overlayState);
  latestOverlayRef.current = overlayState;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let cancelled = false;
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled && !cancelled) {
        settled = true;
        onFallbackRef.current('3D map took too long to load — switched back to 2D.');
      }
    }, LOAD_TIMEOUT_MS);

    mountMap3DEngine(el, latestOverlayRef.current, (target) => onSelectRef.current(target))
      .then((controller) => {
        if (cancelled) {
          controller.dispose();
          return;
        }
        settled = true;
        clearTimeout(timer);
        controllerRef.current = controller;
        controller.updateOverlays(latestOverlayRef.current);
        setReady(true);
      })
      .catch(() => {
        if (cancelled || settled) return;
        settled = true;
        clearTimeout(timer);
        onFallbackRef.current('3D map unavailable on this device — switched back to 2D.');
      });

    return () => {
      cancelled = true;
      clearTimeout(timer);
      controllerRef.current?.dispose();
      controllerRef.current = null;
    };
  }, []);

  // Push live queue / offer / filter / route updates without reloading the GLB
  useEffect(() => {
    controllerRef.current?.updateOverlays(overlayState);
  }, [overlayState]);

  // Smooth fly-to when a pin or "Center on my location" sets focus
  useEffect(() => {
    if (!focus || !controllerRef.current) return;
    const [wx, , wz] = gridToWorld(focus.x, focus.y, 0);
    controllerRef.current.flyToWorld(wx, wz, 220);
  }, [focus]);

  return (
    <View style={[styles.viewport, fill ? styles.fill : styles.card]}>
      <div
        ref={containerRef}
        aria-label="NIBIRU 3D venue map"
        style={{ width: '100%', height: '100%', position: 'relative' }}
      />
      {!ready && (
        <View style={[StyleSheet.absoluteFill, styles.loader]} pointerEvents="none">
          <ActivityIndicator color={color.accent} size="large" />
          <Label variant="caption" tint={color.textMuted}>
            Loading 3D festival grounds…
          </Label>
        </View>
      )}
      <View style={styles.compass} pointerEvents="none">
        <Glass style={styles.compassFace} intensity={24}>
          <Icon name="navigation" size={14} tint={color.accent} />
          <Label variant="caption" style={{ fontSize: 12 }}>
            3D · N
          </Label>
        </Glass>
      </View>
      <Glass style={styles.controls} intensity={32}>
        {onFullscreen && (
          <Pressable
            onPress={onFullscreen}
            accessibilityRole="button"
            accessibilityLabel={fullscreenIcon === 'maximize-2' ? 'Full-screen map' : 'Exit full screen'}
            style={[styles.control, styles.divider, { borderTopWidth: 0 }]}
          >
            {({ pressed }) => (
              <>
                <LiquidFill pressed={pressed} />
                <Icon name={fullscreenIcon} size={18} />
              </>
            )}
          </Pressable>
        )}
        <Pressable
          onPress={() => controllerRef.current?.zoomBy(0.75)}
          accessibilityRole="button"
          accessibilityLabel="Zoom in 3D map"
          style={[styles.control, onFullscreen ? styles.divider : null]}
        >
          {({ pressed }) => (
            <>
              <LiquidFill pressed={pressed} />
              <Icon name="plus" />
            </>
          )}
        </Pressable>
        <Pressable
          onPress={() => controllerRef.current?.zoomBy(1.33)}
          accessibilityRole="button"
          accessibilityLabel="Zoom out 3D map"
          style={[styles.control, styles.divider]}
        >
          {({ pressed }) => (
            <>
              <LiquidFill pressed={pressed} />
              <Icon name="minus" />
            </>
          )}
        </Pressable>
        <Pressable
          onPress={() => controllerRef.current?.resetView()}
          accessibilityRole="button"
          accessibilityLabel="Reset 3D camera"
          style={[styles.control, styles.divider]}
        >
          {({ pressed }) => (
            <>
              <LiquidFill pressed={pressed} />
              <Icon name="rotate-ccw" size={17} />
            </>
          )}
        </Pressable>
      </Glass>
    </View>
  );
}

const styles = StyleSheet.create({
  viewport: {
    overflow: 'hidden',
    backgroundColor: color.canvas,
  },
  card: { aspectRatio: 0.8, borderWidth: 1, borderColor: '#FFEAF54A', borderRadius: radius.lg },
  fill: { flex: 1 },
  loader: {
    backgroundColor: '#100810CC',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  controls: { position: 'absolute', right: 11, bottom: 11, borderRadius: radius.pill },
  control: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  divider: { borderTopWidth: 1, borderColor: color.hairline },
  compass: { position: 'absolute', left: 11, top: 11 },
  compassFace: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5, gap: 5 },
});
