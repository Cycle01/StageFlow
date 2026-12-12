// 2D festival map drawn on the OFFICIAL NIBIRU 2026 map image (assets/map/nibiru_official_2026.jpg, bundled, offline).
// Everything on top (pins, queue badges, route, emergency layer) is drawn in official-image pixels; pack
// positions (MAP.md 0..1000 grid) are converted with gridToPx from navGrid.generated.ts.
import { createElement, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Image, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, LinearGradient as SvgLinear, Path, Polyline, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { STAFF_STYLE } from '../../data/emergencyStaff';
import type { EmergencyVM, MapRoute, OfficialPlace, selectMap } from '../../selectors/map';
import { brandForPlace } from '../../services/foodDirectory';
import { gridToPx, type ImagePoint } from '../../services/offline/walkRoute';
import type { MapTarget } from '../../stores/session';
import { heatTint, type HeatPoint } from '../../services/crowdModel';
import type { Point } from '../../types/api';
import { color, queueColor, radius } from '../../theme/tokens';
import { Glass, Icon, Label, LiquidFill } from '../ui/primitives';

type MapData = ReturnType<typeof selectMap>;
type View3 = { s: number; tx: number; ty: number };

const IMAGE = require('../../assets/map/nibiru_official_2026.jpg');
const IW = 3840, IH = 2016;
/** The festival grounds inside the official image (legend and parking are outside this box). */
const VENUE = { x: 1400, y: 360, w: 2300, h: 1620 };
const MAX_ZOOM = 9;
const FONT = Platform.OS === 'web' ? 'Inter_700, system-ui, -apple-system, Segoe UI, sans-serif' : 'Inter_700';
const DISPLAY = Platform.OS === 'web' ? 'Anton_400, Impact, sans-serif' : 'Anton_400';

export const ROUTE_COLOR = '#2F5BFF';
/** Emergency exit routes are red so they read as "danger, leave this way" on any background. */
export const EMERGENCY_ROUTE = '#FF2D3D';
const OFFICIAL_TINT: Record<string, string> = {
  food: '#FF7A3D', coffee: '#A8703F', bar: '#EC4AA4', shop: '#8B5CF6', beauty: '#E470B2', activity: '#22B268',
  entertainment: '#3F8FE0', venue: '#F6C53C', medical: '#EF4646', toilets: '#12B6C9', entrance: '#F2A133',
  service: '#6B7A90', partner: '#B4669F', police: '#4F8BFF', help_desk: '#45D2FF', atm: '#6B7A90', top_up: '#6B7A90',
  locker: '#6B7A90', tickets: '#F2A133', vip: '#F6C53C', deposit: '#6B7A90', sport: '#FF7A1A', lidl: '#0050AA',
};
const OFFICIAL_GLYPH: Record<string, string> = {
  shop: 'S', beauty: '✿', activity: '★', entertainment: '★', venue: '♪', medical: '+', toilets: 'WC', entrance: '→',
  service: 'i', partner: '●', police: 'P', help_desk: 'i', atm: '$', top_up: '₤', locker: 'L', tickets: 'T', vip: 'V',
  deposit: '♻', sport: '⚽', lidl: 'L', coffee: 'C', bar: 'B', food: 'F',
};

/** An official place: a brand badge for food, coffee and bars (tap opens its card and menu), a glyph dot otherwise. */
function OfficialPin({ item, u, active, named, tiny }: { item: OfficialPlace; u: number; active: boolean; named: boolean; tiny: boolean }) {
  const brand = ['food', 'coffee', 'bar'].includes(item.kind) ? brandForPlace(item.id) : null;
  const tint = brand?.palette[0] ?? OFFICIAL_TINT[item.kind] ?? '#6B7A90';
  const r = (brand ? 11 : 8) * (active ? 1.35 : 1);
  const glyph = brand ? brand.badge.slice(0, 3) : OFFICIAL_GLYPH[item.kind] ?? '•';
  // Zoomed out: small dots in the place's colour, so the venue stays readable.
  if (tiny && !active) return <G transform={`scale(${u.toFixed(4)})`}>
    <Circle r={9} fill="transparent" /><Circle r={3.6} fill={tint} stroke="#FFFFFF" strokeWidth={1.2} />
  </G>;
  return <G transform={`scale(${u.toFixed(4)})`}>
    <Circle r={r + 9} fill="transparent" />
    {active && <Circle r={r + 6} fill={tint} opacity={0.3} />}
    <Circle r={r + 1.5} cy={1.5} fill="#0B0B10" opacity={0.3} />
    <Circle r={r} fill={tint} stroke="#FFFFFF" strokeWidth={2} />
    <SvgText fontFamily={brand ? DISPLAY : FONT} y={brand ? (glyph.length > 2 ? 3.4 : 4) : 3.6} textAnchor="middle"
      fontSize={brand ? (glyph.length > 2 ? 8 : 10) : glyph.length > 1 ? 7.5 : 10} fontWeight={brand ? '400' : '800'} fill="#FFFFFF">{glyph}</SvgText>
    {named && <>
      <SvgText fontFamily={FONT} y={-r - 6} textAnchor="middle" fontSize={10.5} fontWeight="700" fill="#FFFFFF" stroke="#110A10" strokeWidth={3} strokeLinejoin="round">{item.name}</SvgText>
      <SvgText fontFamily={FONT} y={-r - 6} textAnchor="middle" fontSize={10.5} fontWeight="700" fill="#FFFFFF">{item.name}</SvgText>
    </>}
  </G>;
}
const pts = (values: ImagePoint[]) => values.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

function Marker({ at, label, onSelect, children }: { at: ImagePoint; label: string; onSelect?: () => void; children: ReactNode }) {
  const transform = `translate(${at.x.toFixed(1)},${at.y.toFixed(1)})`;
  if (Platform.OS === 'web') {
    // An SVG group on web, so the accessibility role does not create an HTML button inside the SVG.
    return createElement('g', {
      transform, 'aria-label': label, role: onSelect ? 'button' : 'img', tabIndex: onSelect ? 0 : undefined,
      style: onSelect ? { cursor: 'pointer', outline: 'none' } : undefined, onClick: onSelect,
      onKeyDown: onSelect && ((event: KeyboardEvent<SVGGElement>) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault(); onSelect();
      }),
    }, children);
  }
  return <G transform={transform} accessibilityLabel={label} accessibilityRole={onSelect ? 'button' : 'image'} onPress={onSelect}>{children}</G>;
}

/** Label geometry in screen px (drawn inside a scale(u) group, so it keeps its size at every zoom). */
const TIP = 6;
const shortName = (name: string) => (name.length > 20 ? `${name.slice(0, 19)}…` : name);
function vendorBox(mode: 'card' | 'chip', name: string) {
  return mode === 'card' ? { w: 46 + shortName(name).length * 6.3, h: 28 } : { w: 36, h: 20 };
}
const zoneText = (zone: { kind: string; name: string }) => zone.name.toUpperCase();
const zoneWidth = (zone: { kind: string; name: string }) => zoneText(zone).length * 6.6 + (zone.kind === 'stage' ? 34 : 22);
type Box = [number, number, number, number];
const overlaps = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/** Arrow heads every ~70 screen px along the route so the direction reads at a glance. */
function chevrons(path: ImagePoint[], spacing: number) {
  const out: { x: number; y: number; deg: number }[] = [];
  let carry = spacing * 0.6;
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1], b = path[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const deg = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    let d = carry;
    while (d < len) { out.push({ x: a.x + (b.x - a.x) * d / len, y: a.y + (b.y - a.y) * d / len, deg }); d += spacing; }
    carry = d - len;
  }
  return out;
}

function RouteLine({ path, u, core, dashed, arrows = true }: { path: ImagePoint[]; u: number; core: string; dashed?: boolean; arrows?: boolean }) {
  const p = pts(path);
  return <>
    <Polyline points={p} fill="none" stroke="#0B0B10" strokeOpacity={0.35} strokeWidth={14 * u} strokeLinecap="round" strokeLinejoin="round" />
    <Polyline points={p} fill="none" stroke="#FFFFFF" strokeWidth={11 * u} strokeLinecap="round" strokeLinejoin="round" />
    <Polyline points={p} fill="none" stroke={core} strokeWidth={7 * u} strokeLinecap="round" strokeLinejoin="round"
      strokeDasharray={dashed ? `${10 * u} ${8 * u}` : undefined} />
    {arrows && chevrons(path, 70 * u).map((c, i) => <Path key={i} d="M -2.6 -3.2 L 1.8 0 L -2.6 3.2" fill="none" stroke="#FFFFFF"
      strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round"
      transform={`translate(${c.x.toFixed(1)},${c.y.toFixed(1)}) rotate(${c.deg.toFixed(0)}) scale(${u.toFixed(3)})`} />)}
  </>;
}

/** Dark text with a white halo (react-native-svg has no paint-order, so the halo is a second text underneath). */
function HaloText({ y, size, u, children }: { y: number; size: number; u: number; children: string }) {
  return <>
    <SvgText fontFamily={FONT} y={y} textAnchor="middle" fontSize={size} fontWeight="700" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth={3.4 * u} strokeLinejoin="round">{children}</SvgText>
    <SvgText fontFamily={FONT} y={y} textAnchor="middle" fontSize={size} fontWeight="700" fill="#17111A">{children}</SvgText>
  </>;
}

function PoiGlyph({ category, u }: { category: string; u: number }) {
  const urgent = category === 'first_aid' || category === 'security';
  const tint = urgent ? '#E5243B' : '#0E7490';
  const glyph = category === 'first_aid' ? '+' : category === 'water' ? '≈' : category === 'toilets' ? 'WC'
    : category === 'shuttle_stop' ? 'BUS' : category === 'rideshare' ? 'CAR' : category === 'security' ? '!' : '•';
  const w = (glyph.length > 2 ? 30 : glyph.length > 1 ? 26 : 20) * u;
  return <>
    <Rect x={-w / 2} y={-10 * u} width={w} height={20 * u} rx={10 * u} fill="#FFFFFF" stroke={tint} strokeWidth={2 * u} />
    <SvgText fontFamily={FONT} y={4.5 * u} textAnchor="middle" fontSize={(glyph.length > 1 ? 9.5 : 14) * u} fontWeight="800" fill={tint}>{glyph}</SvgText>
  </>;
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** One sonar ring that grows and fades out, looping; `delay` (0..1) staggers several rings. */
function Sonar({ u, delay, tint }: { u: number; delay: number; tint: string }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withRepeat(withTiming(1, { duration: 2400, easing: Easing.out(Easing.quad) }), -1, false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const props = useAnimatedProps(() => {
    const c = (t.value + delay) % 1;
    return { r: (12 + c * 30) * u, opacity: (1 - c) * 0.6 };
  });
  return <AnimatedCircle animatedProps={props} fill="none" stroke={tint} strokeWidth={2.2 * u} />;
}

/** "You are here": glow, sonar rings, a white puck with a blue-pink gradient core and a small "You" tag. */
function YouMarker({ at, u }: { at: ImagePoint; u: number }) {
  return <G transform={`translate(${at.x.toFixed(1)},${at.y.toFixed(1)})`} accessibilityLabel="You are here">
    <Defs>
      <RadialGradient id="youGlow" cx="50%" cy="50%" r="50%">
        <Stop offset="0" stopColor="#6E8CFF" stopOpacity={0.55} /><Stop offset="0.5" stopColor={color.accent} stopOpacity={0.22} />
        <Stop offset="1" stopColor={color.accent} stopOpacity={0} />
      </RadialGradient>
      <RadialGradient id="youCore" cx="38%" cy="32%" r="70%">
        <Stop offset="0" stopColor="#FFE3F1" /><Stop offset="0.4" stopColor={color.accent} /><Stop offset="1" stopColor={ROUTE_COLOR} />
      </RadialGradient>
      <SvgLinear id="youTag" x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor="#5B6BFF" /><Stop offset="1" stopColor={ROUTE_COLOR} />
      </SvgLinear>
    </Defs>
    <Circle r={40 * u} fill="url(#youGlow)" />
    <Sonar u={u} delay={0} tint="#7F9BFF" />
    <Sonar u={u} delay={0.5} tint={color.accent} />
    <Circle r={12.5 * u} fill="#0B0B10" opacity={0.25} cy={1.5 * u} />
    <Circle r={12 * u} fill="#FFFFFF" />
    <Circle r={8.6 * u} fill="url(#youCore)" />
    <Circle r={3 * u} cx={-2.5 * u} cy={-3 * u} fill="#FFFFFF" opacity={0.75} />
    <G transform={`translate(0,${(-30 * u).toFixed(2)}) scale(${u.toFixed(4)})`}>
      <Rect x={-20} y={-11} width={40} height={20} rx={10} fill="url(#youTag)" stroke="#FFFFFF" strokeWidth={1.6} />
      <Path d="M -4 8.5 L 0 13 L 4 8.5 Z" fill={ROUTE_COLOR} />
      <SvgText fontFamily={FONT} y={3.6} textAnchor="middle" fontSize={10.5} fontWeight="700" fill="#FFFFFF">You</SvgText>
    </G>
  </G>;
}

/** Crowd heat in image space: one radial pool per hotspot, sized and coloured by how packed it is. */
function HeatLayer({ heat }: { heat: HeatPoint[] }) {
  const spots = [...heat].filter((spot) => spot.heat > 0.12).sort((a, b) => a.heat - b.heat);
  return <G pointerEvents="none">
    <Rect width={IW} height={IH} fill="#1A0508" opacity={0.18} />
    <Defs>
      {spots.map((spot) => <RadialGradient key={spot.id} id={`mapheat-${spot.id}`} cx="50%" cy="50%" r="50%">
        <Stop offset="0" stopColor={spot.heat > 0.6 ? '#FFD9B0' : heatTint(spot.heat)} stopOpacity={0.45 + spot.heat * 0.45} />
        <Stop offset="0.3" stopColor={heatTint(spot.heat)} stopOpacity={0.35 + spot.heat * 0.4} />
        <Stop offset="0.65" stopColor={heatTint(spot.heat)} stopOpacity={0.12 + spot.heat * 0.18} />
        <Stop offset="1" stopColor={heatTint(spot.heat)} stopOpacity={0} />
      </RadialGradient>)}
    </Defs>
    {spots.map((spot) => {
      const r = spot.spread * (0.3 + spot.heat * 0.4);
      return <Circle key={spot.id} cx={spot.px} cy={spot.py} r={r} fill={`url(#mapheat-${spot.id})`} />;
    })}
  </G>;
}

export interface FestivalMapProps {
  data: MapData;
  zoneId: string;
  highlightStages: boolean;
  route: MapRoute | null;
  emergency: EmergencyVM | null;
  showOfficial: boolean;
  selected: MapTarget | null;
  onSelect: (target: MapTarget) => void;
  focus: Point | null;
  /** Fill the parent (full-screen map) instead of the 4:5 card of the Map tab. */
  fill?: boolean;
  onFullscreen?: () => void;
  fullscreenIcon?: 'maximize-2' | 'minimize-2';
  /** The user's pinned spot or GPS fix (image px); replaces the zone centre as "you are here". */
  myPosition?: (ImagePoint & { source: 'gps' | 'manual' }) | null;
  /** When true, the next tap pins the user's spot. A long-press always does. */
  placing?: boolean;
  onPlace?: (at: ImagePoint) => void;
  /** Crowd heat to draw under the pins (red where packed). */
  heat?: HeatPoint[] | null;
}

export function FestivalMap({
  data, zoneId, highlightStages, route, emergency, showOfficial, selected, onSelect, focus, fill, onFullscreen, fullscreenIcon = 'maximize-2',
  myPosition, placing, onPlace, heat,
}: FestivalMapProps) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View3>({ s: 1, tx: 0, ty: 0 });
  const viewRef = useRef<View3>(view);
  const panStart = useRef<View3>(view);
  const pinchStart = useRef<View3>(view);
  const pinchCenter = useRef({ x: 0, y: 0 });
  const pinchActive = useRef(false);
  const placed = useRef(false);
  const s = useSharedValue(1), tx = useSharedValue(0), ty = useSharedValue(0);

  const { w: W, h: H } = size;
  // k0: image px -> screen px at zoom 1, chosen so the whole venue fits ("contain").
  const k0 = W && H ? Math.min(W / VENUE.w, H / VENUE.h) : 0.1;

  function clamp(next: View3): View3 {
    const scale = Math.max(1, Math.min(MAX_ZOOM, next.s));
    const k = k0 * scale;
    const axis = (t: number, viewport: number, start: number, length: number, full: number) => {
      const span = length * k;
      const offset = (start - full / 2) * k; // venue start relative to the image centre, on screen
      if (span <= viewport) return (viewport - span) / 2 - viewport / 2 - offset;
      const min = viewport - span - viewport / 2 - offset, max = -viewport / 2 - offset;
      return Math.max(min, Math.min(max, t));
    };
    return { s: scale, tx: axis(next.tx, W, VENUE.x, VENUE.w, IW), ty: axis(next.ty, H, VENUE.y, VENUE.h, IH) };
  }
  function apply(next: View3, smooth = false, commit = false) {
    const v = clamp(next);
    viewRef.current = v;
    const t = (value: number) => smooth ? withTiming(value, { duration: 260 }) : value;
    s.value = t(v.s); tx.value = t(v.tx); ty.value = t(v.ty);
    if (commit) setView(v);
  }
  function centreOn(p: ImagePoint, scale: number) {
    const k = k0 * scale;
    apply({ s: scale, tx: -(p.x - IW / 2) * k, ty: -(p.y - IH / 2) * k }, true, true);
  }

  // First layout: start zoomed onto where you are, so pins are readable immediately.
  useEffect(() => {
    if (!W || !H) return;
    const here = data.zones.find((zone) => zone.id === zoneId);
    if (!placed.current && here) { placed.current = true; centreOn(gridToPx(here.x, here.y), fill ? 1.6 : 2.1); }
    else apply(viewRef.current, false, true);
  }, [W, H]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!focus || !W) return;
    centreOn(gridToPx(focus.x, focus.y), Math.max(viewRef.current.s, 2.4));
  }, [focus, W]); // eslint-disable-line react-hooks/exhaustive-deps

  // Frame a new route so its whole line is visible.
  useEffect(() => {
    const path = emergency ? emergency.primary?.walk?.px : route?.walk?.px;
    if (!path?.length || !W) return;
    const xs = path.map((p) => p.x), ys = path.map((p) => p.y);
    const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    const scale = Math.min(MAX_ZOOM, Math.max(1, Math.min(W * 0.78 / ((box.x1 - box.x0 + 120) * k0), H * 0.7 / ((box.y1 - box.y0 + 120) * k0))));
    centreOn({ x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 }, scale);
  }, [route?.key, emergency?.primary?.id, W]); // eslint-disable-line react-hooks/exhaustive-deps

  function zoomBy(factor: number) {
    const v = viewRef.current;
    const next = Math.max(1, Math.min(MAX_ZOOM, v.s * factor));
    apply({ s: next, tx: v.tx * next / v.s, ty: v.ty * next / v.s }, true, true);
  }

  const pan = Gesture.Pan().minDistance(6).maxPointers(1).runOnJS(true)
    .onStart(() => { panStart.current = viewRef.current; })
    .onUpdate((event) => {
      if (pinchActive.current) return;
      const v = panStart.current;
      apply({ s: v.s, tx: v.tx + event.translationX, ty: v.ty + event.translationY });
    })
    .onFinalize(() => setView(viewRef.current));
  const pinch = Gesture.Pinch().runOnJS(true)
    .onStart((event) => {
      pinchActive.current = true;
      pinchStart.current = viewRef.current;
      pinchCenter.current = { x: event.focalX - W / 2, y: event.focalY - H / 2 };
    })
    .onUpdate((event) => {
      const v = pinchStart.current;
      const next = Math.max(1, Math.min(MAX_ZOOM, v.s * event.scale));
      const ratio = next / v.s, f = pinchCenter.current;
      apply({ s: next, tx: f.x + (v.tx - f.x) * ratio, ty: f.y + (v.ty - f.y) * ratio });
    })
    .onFinalize(() => { pinchActive.current = false; setView(viewRef.current); });
  const doubleTap = Gesture.Tap().numberOfTaps(2).runOnJS(true).onEnd((event) => {
    const v = viewRef.current;
    const next = Math.min(MAX_ZOOM, v.s * 1.8), ratio = next / v.s;
    const f = { x: event.x - W / 2, y: event.y - H / 2 };
    apply({ s: next, tx: f.x + (v.tx - f.x) * ratio, ty: f.y + (v.ty - f.y) * ratio }, true, true);
  });
  // Screen point (inside the map view) -> official-map image px, undoing the pan/zoom transform.
  const toImage = (x: number, y: number): ImagePoint => {
    const v = viewRef.current;
    return { x: IW / 2 + (x - W / 2 - v.tx) / (v.s * k0), y: IH / 2 + (y - H / 2 - v.ty) / (v.s * k0) };
  };
  const placeTap = Gesture.Tap().numberOfTaps(1).maxDuration(250).enabled(!!placing && !!onPlace).runOnJS(true)
    .onEnd((event, ok) => { if (ok && onPlace) onPlace(toImage(event.x, event.y)); });
  const longPress = Gesture.LongPress().minDuration(550).enabled(!!onPlace).runOnJS(true)
    .onStart((event) => { if (onPlace) onPlace(toImage(event.x, event.y)); });
  const animated = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: s.value }] }));

  // u = image px per screen px: multiply a size in screen px by u to draw it at constant on-screen size.
  const u = 1 / (k0 * view.s);
  const detail = k0 * view.s; // screen px per image px
  const showNames = detail > 0.42; // zone labels
  const showVendorNames = detail > 0.8;
  const showOfficialNames = detail > 0.62;
  const here = data.zones.find((zone) => zone.id === zoneId);
  const herePx = myPosition ? { x: myPosition.x, y: myPosition.y } : here ? gridToPx(here.x, here.y) : null;
  const isSelected = (kind: MapTarget['kind'], id: string) => selected?.kind === kind && selected.id === id;
  const destination = route?.walk?.px[route.walk.px.length - 1];
  // Collision layout in screen px: stages and "you are here" first, then stands by priority (selected,
  // surge, offer, open), then facilities. A stand that does not fit as a card becomes a chip, then a dot.
  const layout = useMemo(() => {
    const scale = 1 / u; // screen px per image px
    const placed: Box[] = [];
    const box = (p: ImagePoint, w: number, h: number, above: number): Box => {
      const x = p.x * scale, y = p.y * scale;
      return [x - w / 2 - 2, y - above - h - 2, x + w / 2 + 2, y - above + 2];
    };
    const tryPlace = (b: Box, force = false) => {
      if (!force && placed.some((other) => overlaps(b, other))) return false;
      placed.push(b);
      return true;
    };
    if (herePx) tryPlace(box(herePx, 26, 26, -13), true);
    const zones = [...data.zones].sort((a, b) => Number(b.kind === 'stage') - Number(a.kind === 'stage')).map((zone) => {
      const stage = zone.kind === 'stage';
      const wanted = stage || showNames || isSelected('zone', zone.id);
      const show = wanted && tryPlace(box(gridToPx(zone.x, zone.y), zoneWidth(zone), 24, TIP), stage);
      return { zone, show };
    });
    const rank = (v: (typeof data.vendors)[number]) => (isSelected('vendor', v.id) ? 100 : 0) + (v.queue?.level === 'surge' ? 8 : 0)
      + (v.hasOffer ? 5 : 0) + (v.is_open ? 10 : 0);
    const vendors = [...data.vendors].sort((a, b) => rank(b) - rank(a) || a.id.localeCompare(b.id)).map((vendor) => {
      const at = gridToPx(vendor.x, vendor.y);
      const card = vendorBox('card', vendor.name), chip = vendorBox('chip', vendor.name);
      const wantCard = detail > 0.55 || isSelected('vendor', vendor.id);
      const mode: 'card' | 'chip' | 'dot' = wantCard && tryPlace(box(at, card.w, card.h, TIP), isSelected('vendor', vendor.id)) ? 'card'
        : tryPlace(box(at, chip.w, chip.h, TIP)) ? 'chip' : 'dot';
      return { vendor, mode };
    });
    const pois = data.pois.map((poi) => ({ poi, show: isSelected('poi', poi.id) || tryPlace(box(gridToPx(poi.x, poi.y), 26, 22, -11)) }));
    // Draw order: dots under chips under cards, so a folded stand never covers a readable one.
    const order = { dot: 0, chip: 1, card: 2 } as const;
    vendors.sort((x, y) => order[x.mode] - order[y.mode]);
    return { zones, vendors, pois };
  }, [data, u, detail, showNames, selected, herePx?.x, herePx?.y]); // eslint-disable-line react-hooks/exhaustive-deps

  const officialList: OfficialPlace[] = useMemo(() => showOfficial && !emergency ? data.official : [], [showOfficial, emergency, data.official]);

  return <View style={[styles.viewport, fill ? styles.fill : styles.card]}
    onLayout={(event) => setSize({ w: event.nativeEvent.layout.width, h: event.nativeEvent.layout.height })}>
    <GestureDetector gesture={Gesture.Simultaneous(pan, pinch, Gesture.Exclusive(doubleTap, placeTap), longPress)}>
      <View style={StyleSheet.absoluteFill} collapsable={false}>
        {W > 0 && <Animated.View style={[styles.layer, { width: IW * k0, height: IH * k0, left: W / 2 - IW * k0 / 2, top: H / 2 - IH * k0 / 2 }, animated]}>
          <Image source={IMAGE} style={[styles.abs, { width: IW * k0, height: IH * k0 }]} resizeMode="stretch" accessibilityIgnoresInvertColors
            accessibilityLabel="Official NIBIRU 2026 festival map" />
          <Svg width={IW * k0} height={IH * k0} viewBox={`0 0 ${IW} ${IH}`} style={styles.abs}>
            {/* Calm the busy base map so our live layer reads first; darker in emergency mode */}
            {emergency ? <Rect width={IW} height={IH} fill="#05030A" opacity={0.5} /> : <Rect width={IW} height={IH} fill="#FFFFFF" opacity={0.28} />}

            {/* Crowd heat: soft red pools where people gather, cooler spots underneath */}
            {!emergency && heat && <HeatLayer heat={heat} />}

            {/* Official NIBIRU places layer (stalls, partners, facilities) */}
            {officialList.map((item) => {
              const active = isSelected('official', item.id);
              return <Marker key={item.id} at={{ x: item.px, y: item.py }} label={item.name}
                onSelect={() => onSelect({ kind: 'official', id: item.id })}>
                <OfficialPin item={item} u={u} active={active} named={showOfficialNames || active} tiny={detail < 0.5} />
              </Marker>;
            })}

            {/* Walking route along the real walkways */}
            {!emergency && route?.walk && <RouteLine path={route.walk.px} u={u} core={ROUTE_COLOR} />}

            {/* Emergency: exit routes, exits and help staff */}
            {emergency && <>
              {/* exits as thin dashed lines (you may need them later); the solid red line goes where help is */}
              {emergency.exits.filter((exit) => exit.id !== emergency.primary?.id).map((exit) => exit.walk && <RouteLine key={exit.id} path={exit.walk.px} u={u * 0.7} core="#00A85A" dashed arrows={false} />)}
              {emergency.primary?.walk && <RouteLine path={emergency.primary.walk.px} u={u * 1.15} core={EMERGENCY_ROUTE} />}
              {emergency.exits.map((exit, index) => {
                const at = gridToPx(exit.point.x, exit.point.y);
                return <Marker key={exit.id} at={at} label={`Exit: ${exit.name}`}>
                  <Rect x={-26 * u} y={-13 * u} width={52 * u} height={26 * u} rx={5 * u} fill={index === 0 ? '#00A85A' : '#0B6B3E'} stroke="#FFFFFF" strokeWidth={2 * u} />
                  <SvgText fontFamily={FONT} y={5 * u} textAnchor="middle" fontSize={13 * u} fontWeight="900" fill="#FFFFFF">EXIT</SvgText>
                </Marker>;
              })}
              {emergency.staff.map((item) => {
                const style = STAFF_STYLE[item.kind];
                return <Marker key={item.id} at={{ x: item.px, y: item.py }} label={`${style.label}: ${item.name}`}
                  onSelect={() => onSelect({ kind: item.id.startsWith('fac_') || item.demo ? 'official' : 'poi', id: item.id })}>
                  <Circle r={18 * u} fill={style.tint} opacity={0.28} />
                  <Circle r={11 * u} fill={style.tint} stroke="#FFFFFF" strokeWidth={2.2 * u} />
                  <SvgText fontFamily={FONT} y={4.5 * u} textAnchor="middle" fontSize={12 * u} fontWeight="900" fill="#FFFFFF">{style.glyph}</SvgText>
                </Marker>;
              })}
            </>}

            {/* Pack POIs (only where they do not cover a stand or a stage) */}
            {!emergency && layout.pois.map(({ poi, show }) => <Marker key={poi.id} at={gridToPx(poi.x, poi.y)} label={poi.name}
              onSelect={() => onSelect({ kind: 'poi', id: poi.id })}>
              <Circle r={14 * u} fill="transparent" />
              {show ? <PoiGlyph category={poi.category} u={u * (isSelected('poi', poi.id) ? 1.25 : 1)} />
                : <Rect x={-3.5 * u} y={-3.5 * u} width={7 * u} height={7 * u} rx={1.5 * u} fill="#FFFFFF" stroke="#0E7490" strokeWidth={1.5 * u} />}
            </Marker>)}

            {/* Vendors: full card, compact minutes chip or dot, whichever fits without overlapping */}
            {!emergency && layout.vendors.map(({ vendor, mode }) => {
              const at = gridToPx(vendor.x, vendor.y);
              const level = vendor.queue?.level ?? 'unknown';
              const tint = queueColor[level];
              const minutes = vendor.queue?.estimated_minutes;
              const num = minutes == null ? '?' : String(minutes);
              const active = isSelected('vendor', vendor.id);
              const label = `${vendor.name}, ${minutes == null ? 'unknown queue' : `${minutes} minute queue`}`;
              const press = vendor.is_open ? () => onSelect({ kind: 'vendor', id: vendor.id }) : undefined;
              if (mode === 'dot') return <Marker key={vendor.id} at={at} label={label} onSelect={press}>
                <Circle r={12 * u} fill="transparent" />
                <Rect x={-5 * u} y={-5 * u} width={10 * u} height={10 * u} rx={2 * u} fill={tint} stroke="#110A10" strokeWidth={1.8 * u} opacity={vendor.is_open ? 1 : 0.45} />
              </Marker>;
              const { w, h } = vendorBox(mode, vendor.name);
              const top = -h - TIP;
              return <Marker key={vendor.id} at={at} label={label} onSelect={press}>
                <G opacity={vendor.is_open ? 1 : 0.45} transform={`scale(${u.toFixed(4)})`}>
                  <Path d={`M -6 ${-TIP - 1} L 0 0 L 6 ${-TIP - 1} Z`} fill={active ? '#FFFFFF' : '#110A10'} />
                  {mode === 'card' ? <>
                    <Rect x={-w / 2} y={top} width={w} height={h} rx={3} fill="#110A10" stroke={active ? '#FFFFFF' : '#110A10'} strokeWidth={2} />
                    <Rect x={-w / 2} y={top} width={30} height={h} rx={3} fill={tint} />
                    <SvgText fontFamily={FONT} x={-w / 2 + 15} y={top + 17} textAnchor="middle" fontSize={14} fontWeight="900" fill="#110A10">{num}</SvgText>
                    <SvgText fontFamily={FONT} x={-w / 2 + 15} y={top + 25} textAnchor="middle" fontSize={6.5} fontWeight="900" fill="#110A10">{num === '?' ? '' : 'MIN'}</SvgText>
                    <SvgText fontFamily={FONT} x={-w / 2 + 38} y={top + 18} fontSize={11.5} fontWeight="700" fill="#FFF4FA">{shortName(vendor.name)}</SvgText>
                  </> : <>
                    <Rect x={-w / 2} y={top} width={w} height={h} rx={3} fill={tint} stroke={active ? '#FFFFFF' : '#110A10'} strokeWidth={2} />
                    <SvgText fontFamily={FONT} y={top + 14.5} textAnchor="middle" fontSize={12} fontWeight="900" fill="#110A10">{num === '?' ? '?' : `${num}m`}</SvgText>
                  </>}
                  {vendor.hasOffer && <>
                    <Rect x={w / 2 - 7} y={top - 7} width={14} height={14} rx={2} fill={color.amber} stroke="#110A10" strokeWidth={1.5} />
                    <SvgText fontFamily={FONT} x={w / 2} y={top + 3.5} textAnchor="middle" fontSize={9} fontWeight="900" fill="#110A10">%</SvgText>
                  </>}
                </G>
              </Marker>;
            })}

            {/* Stages and zones */}
            {layout.zones.map(({ zone, show }) => {
              const at = gridToPx(zone.x, zone.y);
              const stage = zone.kind === 'stage';
              if (!show) {
                return <Marker key={zone.id} at={at} label={zone.name} onSelect={() => onSelect({ kind: 'zone', id: zone.id })}>
                  <Circle r={14 * u} fill="transparent" /><Rect x={-4 * u} y={-4 * u} width={8 * u} height={8 * u} fill="#110A10" stroke="#FFFFFF" strokeWidth={1.5 * u} />
                </Marker>;
              }
              const name = zoneText(zone);
              const width = zoneWidth(zone);
              const hot = stage && (highlightStages || isSelected('zone', zone.id));
              return <Marker key={zone.id} at={at} label={zone.name} onSelect={() => onSelect({ kind: 'zone', id: zone.id })}>
                <G transform={`scale(${u.toFixed(4)})`}>
                  <Path d={`M -6 ${-TIP - 1} L 0 0 L 6 ${-TIP - 1} Z`} fill={hot ? color.accent : stage ? '#110A10' : '#FFFFFF'} />
                  <Rect x={-width / 2} y={-24 - TIP} width={width} height={24} rx={12} fill={hot ? color.accent : stage ? '#110A10EB' : '#FFFFFFF2'}
                    stroke={stage ? (hot ? '#FFFFFF' : color.accent2 + '88') : '#110A1033'} strokeWidth={1.2} />
                  {stage && <Circle cx={-width / 2 + 13} cy={-12 - TIP} r={3.6} fill={hot ? '#110A10' : color.accent} />}
                  <SvgText fontFamily={stage ? DISPLAY : FONT} x={stage ? 6 : 0} y={-7.5 - TIP} textAnchor="middle" fontSize={stage ? 12.5 : 10.5}
                    fontWeight={stage ? '400' : '700'} letterSpacing={0.6}
                    fill={hot ? color.onAccent : stage ? '#FFFFFF' : '#110A10'}>{name}</SvgText>
                </G>
              </Marker>;
            })}

            {/* Destination pin */}
            {!emergency && destination && <G transform={`translate(${destination.x.toFixed(1)},${destination.y.toFixed(1)})`}>
              <Path d={`M 0 0 C ${-4 * u} ${-8 * u} ${-13 * u} ${-13 * u} ${-13 * u} ${-23 * u} A ${13 * u} ${13 * u} 0 1 1 ${13 * u} ${-23 * u} C ${13 * u} ${-13 * u} ${4 * u} ${-8 * u} 0 0 Z`}
                fill={ROUTE_COLOR} stroke="#FFFFFF" strokeWidth={2 * u} />
              <Circle cy={-23 * u} r={5 * u} fill="#FFFFFF" />
            </G>}

            {/* You are here */}
            {herePx && <YouMarker at={herePx} u={u} />}
          </Svg>
        </Animated.View>}
      </View>
    </GestureDetector>

    <View style={styles.compass} pointerEvents="none"><Glass style={styles.compassFace} intensity={24}>
      <Icon name="navigation" size={13} tint={color.cyan} /><Label variant="caption" style={{ fontSize: 12 }}>Official map 2026</Label>
    </Glass></View>
    <Glass style={styles.controls} intensity={32}>
      {onFullscreen && <Pressable onPress={onFullscreen} accessibilityRole="button" accessibilityLabel={fullscreenIcon === 'maximize-2' ? 'Full-screen map' : 'Exit full screen'} style={styles.control}>
        {({ pressed }) => <><LiquidFill pressed={pressed} /><Icon name={fullscreenIcon} size={18} /></>}
      </Pressable>}
      <Pressable onPress={() => zoomBy(1.6)} accessibilityRole="button" accessibilityLabel="Zoom in" style={[styles.control, onFullscreen && styles.divider]}>
        {({ pressed }) => <><LiquidFill pressed={pressed} /><Icon name="plus" /></>}
      </Pressable>
      <Pressable onPress={() => zoomBy(1 / 1.6)} accessibilityRole="button" accessibilityLabel="Zoom out" style={[styles.control, styles.divider]}>
        {({ pressed }) => <><LiquidFill pressed={pressed} /><Icon name="minus" /></>}
      </Pressable>
      <Pressable onPress={() => herePx && centreOn(herePx, Math.max(viewRef.current.s, 2.4))} accessibilityRole="button" accessibilityLabel="Center on my location" style={[styles.control, styles.divider]}>
        {({ pressed }) => <><LiquidFill pressed={pressed} /><Icon name="crosshair" size={18} tint={color.cyan} /></>}
      </Pressable>
    </Glass>
  </View>;
}

const styles = StyleSheet.create({
  viewport: { overflow: 'hidden', backgroundColor: '#B8EFA3' },
  card: { aspectRatio: 0.8, borderWidth: 1, borderColor: '#FFEAF54A', borderRadius: radius.lg },
  fill: { flex: 1 },
  layer: { position: 'absolute' },
  abs: { position: 'absolute', left: 0, top: 0 },
  controls: { position: 'absolute', right: 10, bottom: 10, borderRadius: radius.pill },
  control: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  divider: { borderTopWidth: 1, borderColor: color.hairline },
  compass: { position: 'absolute', left: 10, top: 10 },
  compassFace: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5, gap: 5, borderRadius: radius.pill },
});
