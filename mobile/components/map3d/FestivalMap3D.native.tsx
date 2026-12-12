import { useIsFocused } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentType, type Ref } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';
import type { MapTarget } from '../../stores/session';
import { color, radius } from '../../theme/tokens';
import { Action, Glass, Icon, Label, LiquidFill } from '../ui/primitives';
import { BEACH_MAP_LITE_BASE64 } from './assets/beachMapLite';
import { DRACO_JS_BASE64, DRACO_WASM_BASE64 } from './assets/dracoDecoder';
import {
  buildOverlayState,
  gridToWorld,
  LOAD_TIMEOUT_MS,
  SLOW_LOAD_MS,
  type FestivalMap3DProps,
} from './coords';
import { buildMap3DWebViewHtml } from './webviewHtml';

let cachedHtml: string | null = null;
const html = () => (cachedHtml ??= buildMap3DWebViewHtml());
const CHUNK = 192 * 1024;
const split = (text: string) => Array.from({ length: Math.ceil(text.length / CHUNK) }, (_, i) => text.slice(i * CHUNK, (i + 1) * CHUNK));
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 16));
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
  const [progress, setProgress] = useState(0.05);
  const [slow, setSlow] = useState(false);
  const settledRef = useRef(false);
  const focused = useIsFocused();
  const fail = (reason: string) => {
    if (settledRef.current) return;
    settledRef.current = true;
    onFallbackRef.current(reason);
  };

  const overlayState = useMemo(
    () => buildOverlayState(data, zoneId, highlightStages, route, emergency),
    [data, zoneId, highlightStages, route, emergency],
  );
  const latestOverlayRef = useRef(overlayState);
  latestOverlayRef.current = overlayState;

  // Slow phones: offer 2D after SLOW_LOAD_MS, fall back on our own only after LOAD_TIMEOUT_MS.
  useEffect(() => {
    settledRef.current = false;
    const slowTimer = setTimeout(() => { if (!settledRef.current) setSlow(true); }, SLOW_LOAD_MS);
    const timer = setTimeout(() => fail('3D map took too long to load — switched back to 2D.'), LOAD_TIMEOUT_MS);
    return () => { clearTimeout(slowTimer); clearTimeout(timer); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Stop drawing while the Map tab is hidden or the app is in the background (battery, heat).
  useEffect(() => {
    if (!ready) return;
    const push = (paused: boolean) => webViewRef.current?.injectJavaScript(`window.__map3d && window.__map3d.setPaused(${paused}); true;`);
    push(!focused);
    const sub = AppState.addEventListener('change', (state) => push(state !== 'active' || !focused));
    return () => sub.remove();
  }, [focused, ready]);

  async function sendModel() {
    const parts = [
      ...split(BEACH_MAP_LITE_BASE64).map((text) => ['glb', text] as const),
      ...split(DRACO_JS_BASE64).map((text) => ['dracoJs', text] as const),
      ...split(DRACO_WASM_BASE64).map((text) => ['dracoWasm', text] as const),
    ];
    const view = webViewRef.current;
    if (!view) return;
    view.injectJavaScript(`window.__map3d && window.__map3d.begin(${parts.length}); true;`);
    for (const [key, text] of parts) {
      if (settledRef.current && !webViewRef.current) return;
      webViewRef.current?.injectJavaScript(`window.__map3d && window.__map3d.chunk(${JSON.stringify(key)}, ${JSON.stringify(text)}); true;`);
      await pause();
    }
    webViewRef.current?.injectJavaScript(`window.__map3d && window.__map3d.finish(${JSON.stringify(latestOverlayRef.current)}); true;`);
  }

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
        | { type: 'progress'; value: number }
        | { type: 'select'; target: MapTarget };

      if (msg.type === 'booted') {
        setProgress(0.1);
        void sendModel();
      } else if (msg.type === 'progress') {
        setProgress((value) => Math.max(value, Math.min(0.95, msg.value)));
      } else if (msg.type === 'ready') {
        settledRef.current = true;
        setProgress(1);
        setSlow(false);
        setReady(true);
      } else if (msg.type === 'select' && msg.target) {
        onSelectRef.current(msg.target);
      } else if (msg.type === 'error') {
        fail('3D map failed to load — switched back to 2D.');
      }
    } catch {
      // Ignore malformed messages
    }
  }

  return (
    <View style={[styles.viewport, fill ? styles.fill : styles.card]}>
      <NativeWebView
        ref={webViewRef}
        source={{ html: html() }}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        allowsInlineMediaPlayback
        onMessage={handleMessage}
        onError={() => fail('3D map unavailable — switched back to 2D.')}
        // Android kills the WebView renderer when memory runs low; unhandled, that crashes the whole app.
        onRenderProcessGone={() => { settledRef.current = false; fail('3D map ran out of memory — switched back to 2D.'); }}
        onContentProcessDidTerminate={() => { settledRef.current = false; fail('3D map stopped — switched back to 2D.'); }}
        androidLayerType="hardware"
        style={styles.webview}
      />
      {!ready && (
        <View style={[StyleSheet.absoluteFill, styles.loader]} pointerEvents="none">
          <ActivityIndicator color={color.accent} size="large" />
          <Label variant="caption" tint={color.textMuted}>
            {slow ? 'Still building the 3D grounds… this phone needs a bit longer' : 'Loading 3D festival grounds…'}
          </Label>
          <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.round(progress * 100)}%` }]} /></View>
        </View>
      )}
      {!ready && slow && (
        <View style={styles.slowActions}>
          <Action title="Use 2D map" icon="map" onPress={() => fail('Switched to the 2D map.')} />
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
  progressTrack: { width: '60%', height: 4, borderRadius: 2, backgroundColor: '#FFFFFF22', overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: color.accent },
  slowActions: { position: 'absolute', left: 24, right: 24, bottom: 24 },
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
