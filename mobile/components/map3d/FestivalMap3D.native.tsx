import { useEffect, useMemo, useRef, useState, type ComponentType, type Ref } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';
import type { MapTarget } from '../../stores/session';
import { color, radius } from '../../theme/tokens';
import { Glass, Icon, Label, LiquidFill } from '../ui/primitives';
import { BEACH_MAP_LITE_BASE64 } from './assets/beachMapLite';
import { DRACO_JS_BASE64, DRACO_WASM_BASE64 } from './assets/dracoDecoder';
import {
  buildOverlayState,
  gridToWorld,
  LOAD_TIMEOUT_MS,
  type FestivalMap3DProps,
} from './coords';
import { buildMap3DWebViewHtml } from './webviewHtml';

const cachedHtml = buildMap3DWebViewHtml();
const NativeWebView = WebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebView> }>;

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
  const webViewRef = useRef<WebView | null>(null);
  const onSelectRef = useRef(onSelect);
  const onFallbackRef = useRef(onFallback);
  onSelectRef.current = onSelect;
  onFallbackRef.current = onFallback;

  const [ready, setReady] = useState(false);
  const settledRef = useRef(false);

  const overlayState = useMemo(
    () => buildOverlayState(data, zoneId, highlightStages, route, emergency),
    [data, zoneId, highlightStages, route, emergency],
  );
  const latestOverlayRef = useRef(overlayState);
  latestOverlayRef.current = overlayState;

  // 4-second load timeout fallback to 2D
  useEffect(() => {
    settledRef.current = false;
    const timer = setTimeout(() => {
      if (!settledRef.current) {
        settledRef.current = true;
        onFallbackRef.current('3D map took too long to load — switched back to 2D.');
      }
    }, LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, []);

  // Push live overlay updates without reloading the GLB model
  useEffect(() => {
    if (!ready || !webViewRef.current) return;
    const payload = JSON.stringify(overlayState);
    webViewRef.current.injectJavaScript(`window.__map3d && window.__map3d.updateOverlays(${payload}); true;`);
  }, [overlayState, ready]);

  // Smooth fly-to when focus changes
  useEffect(() => {
    if (!ready || !focus || !webViewRef.current) return;
    const [wx, , wz] = gridToWorld(focus.x, focus.y, 0);
    webViewRef.current.injectJavaScript(`window.__map3d && window.__map3d.flyTo(${wx}, ${wz}, 220); true;`);
  }, [focus, ready]);

  function handleMessage(event: WebViewMessageEvent) {
    try {
      const msg = JSON.parse(event.nativeEvent.data) as
        | { type: 'booted' }
        | { type: 'ready' }
        | { type: 'error'; message?: string }
        | { type: 'select'; target: MapTarget };

      if (msg.type === 'booted' && webViewRef.current) {
        const initState = JSON.stringify(latestOverlayRef.current);
        webViewRef.current.injectJavaScript(
          `window.__map3d && window.__map3d.loadModel(${JSON.stringify(BEACH_MAP_LITE_BASE64)}, ${JSON.stringify(DRACO_JS_BASE64)}, ${JSON.stringify(DRACO_WASM_BASE64)}, ${initState}); true;`,
        );
      } else if (msg.type === 'ready') {
        settledRef.current = true;
        setReady(true);
      } else if (msg.type === 'select' && msg.target) {
        onSelectRef.current(msg.target);
      } else if (msg.type === 'error' && !settledRef.current) {
        settledRef.current = true;
        onFallbackRef.current('3D map failed to load — switched back to 2D.');
      }
    } catch {
      // Ignore malformed messages
    }
  }

  return (
    <View style={[styles.viewport, fill ? styles.fill : styles.card]}>
      <NativeWebView
        ref={webViewRef}
        source={{ html: cachedHtml }}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        allowsInlineMediaPlayback
        onMessage={handleMessage}
        onError={() => {
          if (!settledRef.current) {
            settledRef.current = true;
            onFallbackRef.current('3D map unavailable — switched back to 2D.');
          }
        }}
        style={styles.webview}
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
          onPress={() => webViewRef.current?.injectJavaScript('window.__map3d && window.__map3d.zoomBy(0.75); true;')}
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
          onPress={() => webViewRef.current?.injectJavaScript('window.__map3d && window.__map3d.zoomBy(1.33); true;')}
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
          onPress={() => webViewRef.current?.injectJavaScript('window.__map3d && window.__map3d.resetView(); true;')}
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
  webview: { flex: 1, backgroundColor: color.canvas },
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
