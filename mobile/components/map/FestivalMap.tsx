import { createElement, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Line, LinearGradient, Pattern, Polygon, Polyline, Rect, Stop, Text as SvgText } from 'react-native-svg';
import geometry from '../../mocks/map-decorative.json';
import type { MapTarget } from '../../stores/session';
import type { Point } from '../../types/api';
import type { selectMap, selectRoute } from '../../selectors/map';
import { color, queueColor, radius } from '../../theme/tokens';
import { Glass, Icon, Label, LiquidFill } from '../ui/primitives';

type Zoom = { scale: number; x: number; y: number };
type MapData = ReturnType<typeof selectMap>;
const neutral: Zoom = { scale: 1, x: 0, y: 0 };
const coordinates = (points: number[][]) => points.map(([x, y]) => `${x},${y}`).join(' ');
const points = (values: Point[]) => values.map(({ x, y }) => `${x},${y}`).join(' ');

function bounded(scale: number, x: number, y: number, width: number): Zoom {
  const limit = width * (scale - 1) / 2;
  return { scale, x: Math.max(-limit, Math.min(x, limit)), y: Math.max(-limit, Math.min(y, limit)) };
}

function Marker({ point, label, onSelect, opacity = 1, children }: {
  point: Point; label: string; onSelect?: () => void; opacity?: number; children: ReactNode;
}) {
  const transform = `translate(${point.x},${point.y})`;
  if (Platform.OS === 'web') {
    // Keep an SVG group on web so the accessibility role does not create an HTML button inside the map.
    return createElement('g', {
      transform,
      opacity,
      'aria-label': label,
      role: onSelect ? 'button' : 'img',
      tabIndex: onSelect ? 0 : undefined,
      onClick: onSelect,
      onKeyDown: onSelect && ((event: KeyboardEvent<SVGGElement>) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onSelect();
      }),
    }, children);
  }
  return <G transform={transform} opacity={opacity} accessibilityLabel={label}
    accessibilityRole={onSelect ? 'button' : 'image'} onPress={onSelect}>{children}</G>;
}

function PoiSymbol({ category }: { category: string }) {
  const tint = category === 'first_aid' || category === 'security' ? color.crimson : color.cyan;
  if (category === 'first_aid') return <><Line x1="-11" x2="11" stroke={tint} strokeWidth="5" /><Line y1="-11" y2="11" stroke={tint} strokeWidth="5" /></>;
  if (category === 'water') return <Polygon points="0,-11 -8,0 -7,7 0,11 7,7 8,0" fill={tint} />;
  const label = category === 'toilets' ? 'WC' : category === 'shuttle_stop' ? 'S' : category === 'rideshare' ? 'R' : '!';
  return <SvgText y="7" textAnchor="middle" fill={tint} fontWeight="bold" fontSize="18">{label}</SvgText>;
}

export function FestivalMap({ data, zoneId, highlightStages, route, onSelect, focus }: {
  data: MapData;
  zoneId: string;
  highlightStages: boolean;
  route: ReturnType<typeof selectRoute>;
  onSelect: (target: MapTarget) => void;
  focus: Point | null;
}) {
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(neutral);
  const zoomRef = useRef(neutral);
  const panStart = useRef(neutral);
  const pinchStart = useRef(neutral);
  const pinchCenter = useRef({ x: 0, y: 0 });
  const pinchActive = useRef(false);
  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);

  function apply(view: Zoom, smooth = false) {
    zoomRef.current = view;
    scale.value = smooth ? withTiming(view.scale, { duration: 180 }) : view.scale;
    x.value = smooth ? withTiming(view.x, { duration: 180 }) : view.x;
    y.value = smooth ? withTiming(view.y, { duration: 180 }) : view.y;
  }

  useEffect(() => {
    if (!focus || !width) return;
    const zoomLevel = 1.65;
    const target = bounded(zoomLevel, (0.5 - focus.x / 1000) * width * zoomLevel,
      (0.5 - focus.y / 1000) * width * zoomLevel, width);
    apply(target, true);
    setZoom(target);
  }, [focus, width]);

  function changeZoom(delta: number) {
    const previous = zoomRef.current;
    const next = Math.max(1, Math.min(4, previous.scale + delta));
    const view = bounded(next, previous.x * next / previous.scale, previous.y * next / previous.scale, width);
    apply(view, true);
    setZoom(view);
  }

  const pan = Gesture.Pan().minDistance(8).maxPointers(1).runOnJS(true)
    .onStart(() => { panStart.current = zoomRef.current; })
    .onUpdate((event) => {
      if (pinchActive.current) return;
      const previous = panStart.current;
      apply(bounded(previous.scale, previous.x + event.translationX, previous.y + event.translationY, width));
    })
    .onFinalize(() => setZoom(zoomRef.current));
  const pinch = Gesture.Pinch().runOnJS(true)
    .onStart((event) => {
      pinchActive.current = true;
      pinchStart.current = zoomRef.current;
      pinchCenter.current = { x: event.focalX - width / 2, y: event.focalY - width / 2 };
    })
    .onUpdate((event) => {
      const previous = pinchStart.current;
      const next = Math.max(1, Math.min(4, previous.scale * event.scale));
      const ratio = next / previous.scale;
      const focal = pinchCenter.current;
      apply(bounded(next, focal.x + (previous.x - focal.x) * ratio, focal.y + (previous.y - focal.y) * ratio, width));
    })
    .onFinalize(() => { pinchActive.current = false; setZoom(zoomRef.current); });
  const animation = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }] }));
  const hit = width ? 24 * 1000 / (width * zoom.scale) : 25;
  const currentZone = data.zones.find((zone) => zone.id === zoneId);

  return <View style={styles.viewport} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
    <GestureDetector gesture={Gesture.Simultaneous(pan, pinch)}>
      <View style={StyleSheet.absoluteFill} collapsable={false}>
        <Animated.View style={[StyleSheet.absoluteFill, animation]}>
          <Svg width="100%" height="100%" viewBox="0 0 1000 1000" aria-label="Litoral Nights venue map">
            <Defs>
              <LinearGradient id="venue" x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor="#22101F" /><Stop offset="100%" stopColor="#100810" />
              </LinearGradient>
              <LinearGradient id="grounds" x1="0%" y1="10%" x2="100%" y2="90%">
                <Stop offset="0%" stopColor="#3E2438" /><Stop offset="100%" stopColor="#2E1A2A" />
              </LinearGradient>
              <Pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse">
                <Line x2="50" stroke="#FFC4E13B" strokeWidth="1.5" /><Line y2="50" stroke="#FFC4E13B" strokeWidth="1.5" />
              </Pattern>
            </Defs>
            <Rect width="1000" height="1000" fill="url(#venue)" />
            {geometry.venue_outline.map((path, index) => <Polygon key={index} points={coordinates(path)} fill="url(#grounds)" stroke="#FFC4E1" strokeOpacity="0.62" strokeWidth="3" />)}
            <Rect width="1000" height="1000" fill="url(#grid)" />
            <Polygon points={coordinates(geometry.sea)} fill={color.sea} opacity="0.85" />
            {geometry.beach.map((path, index) => <Polygon key={index} points={coordinates(path)} fill="#E9C2D6" opacity="0.7" />)}
            {geometry.camping.map((path, index) => <Polygon key={index} points={coordinates(path)} fill={color.accent2} opacity="0.26" />)}
            {geometry.railway.map((path, index) => <Polyline key={index} points={coordinates(path)} stroke="#9C8193" fill="none" strokeWidth="2" />)}
            {geometry.walkways.map((path, index) => <Polyline key={index} points={coordinates(path)} stroke="#FFC4E1" fill="none"
              opacity="0.42" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />)}
            {route && route.points.length > 1 && <Polyline points={points(route.points)} stroke={color.accent} fill="none"
              strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />}
            {data.zones.map((zone) => {
              const stage = zone.kind === 'stage';
              const current = zone.id === zoneId;
              const stageNearCurrent = stage && !current && currentZone
                && Math.abs(zone.x - currentZone.x) < 180 && Math.abs(zone.y - currentZone.y) < 65;
              const labelOffset = stageNearCurrent ? -44 : stage ? 58 : 49;
              return <Marker key={zone.id} point={zone} label={zone.name} onSelect={() => onSelect({ kind: 'zone', id: zone.id })}>
                <Circle r={hit} fill="transparent" />
                {current && <><Circle r="45" stroke={color.accent} strokeWidth="2" opacity="0.45" fill="none" /><Circle r="34" fill={color.accent + '28'} /></>}
                <Circle r={stage ? 34 : 26} fill={color.surface} stroke={current || (stage && highlightStages) ? color.accent : color.accent2}
                  strokeOpacity={current || stage ? 1 : 0.62} strokeWidth={current ? 5 : 3} />
                {stage && <SvgText y="9" textAnchor="middle" fontSize="27" fill="#FFEAF5">♫</SvgText>}
                {!stage && <Circle r={current ? 10 : 4} fill={current ? color.accent : color.accent2} />}
                {(stage || current) && <SvgText y={labelOffset} textAnchor="middle" fill={color.text}
                  fontSize="23" fontFamily="Inter_600">{zone.name}</SvgText>}
              </Marker>;
            })}
            {data.pois.map((item) => <Marker key={item.id} point={item} label={item.name} onSelect={() => onSelect({ kind: 'poi', id: item.id })}>
              <Circle r={hit} fill="transparent" />
              <Circle r="19" fill="#2A1526" stroke={item.category === 'first_aid' ? color.crimson : color.plum} strokeWidth="2.5" />
              <PoiSymbol category={item.category} />
            </Marker>)}
            {data.vendors.map((vendor) => {
              const tint = queueColor[vendor.queue?.level ?? 'unknown'];
              const minutes = vendor.queue?.estimated_minutes;
              return <Marker key={vendor.id} point={vendor} opacity={vendor.is_open ? 1 : 0.4}
                label={`${vendor.name}, ${minutes == null ? 'unknown queue' : `${minutes} minute queue`}`}
                onSelect={vendor.is_open ? () => onSelect({ kind: 'vendor', id: vendor.id }) : undefined}>
                <Circle r={hit} fill="transparent" />
                <Circle r="22" fill={color.canvas} stroke={tint} strokeWidth={vendor.queue?.level === 'surge' ? 5 : 3.5} />
                <SvgText y="7" textAnchor="middle" fontSize="18" fontFamily="Inter_700" fill={tint}>{minutes == null ? '?' : `${minutes}m`}</SvgText>
                {vendor.hasOffer && <><Circle cx="19" cy="-19" r="13" fill={color.amber} /><SvgText x="19" y="-13" textAnchor="middle" fill={color.canvas} fontSize="17">ϟ</SvgText></>}
              </Marker>;
            })}
          </Svg>
        </Animated.View>
      </View>
    </GestureDetector>
    <View style={styles.compass} pointerEvents="none"><Glass style={styles.compassFace} intensity={24}>
      <Icon name="navigation" size={14} tint={color.cyan} /><Label variant="caption" style={{ fontSize: 12 }}>N</Label>
    </Glass></View>
    <Glass style={styles.controls} intensity={32}>
      <Pressable onPress={() => changeZoom(0.5)} accessibilityRole="button" accessibilityLabel="Zoom in" style={styles.control}>
        {({ pressed }) => <><LiquidFill pressed={pressed} /><Icon name="plus" /></>}
      </Pressable>
      <Pressable onPress={() => changeZoom(-0.5)} accessibilityRole="button" accessibilityLabel="Zoom out" style={[styles.control, styles.divider]}>
        {({ pressed }) => <><LiquidFill pressed={pressed} /><Icon name="minus" /></>}
      </Pressable>
    </Glass>
  </View>;
}

const styles = StyleSheet.create({
  viewport: { aspectRatio: 1, overflow: 'hidden', backgroundColor: color.surface, borderWidth: 1, borderColor: '#FFEAF54A', borderRadius: radius.lg },
  controls: { position: 'absolute', right: 11, bottom: 11, borderRadius: radius.pill },
  control: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  divider: { borderTopWidth: 1, borderColor: color.hairline },
  compass: { position: 'absolute', left: 11, top: 11 },
  compassFace: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 9, paddingVertical: 5, gap: 4 },
});
