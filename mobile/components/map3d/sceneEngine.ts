import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { MapTarget } from '../../stores/session';
import { color, queueColor } from '../../theme/tokens';
import { BEACH_MAP_FULL_BASE64 } from './assets/beachMapFull';
import { DRACO_JS_BASE64, DRACO_WASM_BASE64 } from './assets/dracoDecoder';
import {
  clampTargetXZ,
  DEFAULT_CAMERA_OFFSET,
  DEFAULT_CAMERA_TARGET,
  resolveTargetFromName,
  type Map3DOverlayState,
} from './coords';

// Module-level cache so the GLB is parsed once and reused across 2D/3D toggles.
let cachedGltfPromise: Promise<THREE.Group> | null = null;
let sharedDracoLoader: DRACOLoader | null = null;

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function getDracoLoader(): DRACOLoader {
  if (sharedDracoLoader) return sharedDracoLoader;
  const loader = new DRACOLoader();
  const jsBytes = base64ToUint8Array(DRACO_JS_BASE64);
  const wasmBytes = base64ToUint8Array(DRACO_WASM_BASE64);
  const jsUrl = URL.createObjectURL(new Blob([jsBytes.buffer as ArrayBuffer], { type: 'text/javascript' }));
  const wasmUrl = URL.createObjectURL(new Blob([wasmBytes.buffer as ArrayBuffer], { type: 'application/wasm' }));
  // Three.js DRACOLoader supports custom { js, wasm } decoder paths at runtime.
  (loader as unknown as { setDecoderPath: (p: { js: string; wasm: string }) => void }).setDecoderPath({
    js: jsUrl,
    wasm: wasmUrl,
  });
  sharedDracoLoader = loader;
  return loader;
}

function styleVenueForPinkNight(root: THREE.Object3D): void {
  const matTweaks: Record<string, { color?: number; emissive?: number; emissiveIntensity?: number; roughness?: number; metalness?: number }> = {
    M_SeaShallow: { color: 0x0d2230, emissive: 0x091b28, emissiveIntensity: 0.45, roughness: 0.25, metalness: 0.35 },
    M_Foam: { color: 0x5c7c92, emissive: 0x263f52, emissiveIntensity: 0.25, roughness: 0.6 },
    M_Sand: { color: 0x3b2a36, roughness: 0.9 },
    M_Outside: { color: 0x160d18, roughness: 0.95 },
    M_VenueGround: { color: 0x221524, roughness: 0.9 },
    M_Lawn: { color: 0x1d2d2a, roughness: 0.88 },
    M_LawnDark: { color: 0x162220, roughness: 0.92 },
    M_Path: { color: 0x453144, roughness: 0.82 },
    M_Asphalt: { color: 0x1b1520, roughness: 0.88 },
    M_Plaza: { color: 0x382538, roughness: 0.78 },
    M_TreeA: { color: 0x1f3a36, roughness: 0.85 },
    M_TreeB: { color: 0x26423d, roughness: 0.85 },
    M_Building: { color: 0x281b2a, roughness: 0.85 },
    M_Roof: { color: 0x372238, roughness: 0.8 },
    M_StallPink: { color: 0xff85c0, emissive: 0xff4fa3, emissiveIntensity: 0.28, roughness: 0.45 },
    M_StallMagenta: { color: 0xe6499e, emissive: 0xd9268a, emissiveIntensity: 0.32, roughness: 0.45 },
    M_StallPurple: { color: 0x9b59b6, emissive: 0x6b2f8a, emissiveIntensity: 0.25, roughness: 0.5 },
    M_StallYellow: { color: 0xffc266, emissive: 0xd98a2b, emissiveIntensity: 0.22, roughness: 0.5 },
    M_LED: { color: 0xff9acb, emissive: 0xff62b0, emissiveIntensity: 0.85, roughness: 0.2 },
    M_LEDLime: { color: 0x7fe6d4, emissive: 0x4fd1c5, emissiveIntensity: 0.75, roughness: 0.2 },
  };

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of materials) {
      const std = mat as THREE.MeshStandardMaterial;
      if (!std || !std.name) continue;
      const tweak = matTweaks[std.name];
      if (!tweak) continue;
      if (tweak.color !== undefined && std.color) std.color.setHex(tweak.color);
      if (tweak.emissive !== undefined && std.emissive) std.emissive.setHex(tweak.emissive);
      if (tweak.emissiveIntensity !== undefined) std.emissiveIntensity = tweak.emissiveIntensity;
      if (tweak.roughness !== undefined) std.roughness = tweak.roughness;
      if (tweak.metalness !== undefined) std.metalness = tweak.metalness;
      std.needsUpdate = true;
    }
  });
}

function loadVenueModelCached(): Promise<THREE.Group> {
  if (cachedGltfPromise) return cachedGltfPromise;
  cachedGltfPromise = new Promise<THREE.Group>((resolve, reject) => {
    try {
      const bytes = base64ToUint8Array(BEACH_MAP_FULL_BASE64);
      const loader = new GLTFLoader();
      loader.setDRACOLoader(getDracoLoader());
      loader.parse(
        bytes.buffer as ArrayBuffer,
        '',
        (gltf) => {
          styleVenueForPinkNight(gltf.scene);
          resolve(gltf.scene);
        },
        (err) => {
          cachedGltfPromise = null;
          reject(err instanceof Error ? err : new Error(String(err)));
        },
      );
    } catch (err) {
      cachedGltfPromise = null;
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
  return cachedGltfPromise;
}

function shortLabel(name: string, maxLen = 15): string {
  const cleaned = name
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s+(West|East|North|South)$/i, '')
    .trim();
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1)}…` : cleaned;
}

function createRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function createShopCardTexture(
  name: string,
  minutesLabel: string,
  tintHex: string,
  isSurge: boolean,
  hasOffer: boolean,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Outer glow shadow
  ctx.save();
  ctx.shadowColor = tintHex;
  ctx.shadowBlur = isSurge ? 22 : 12;
  createRoundedRectPath(ctx, 14, 18, 292, 78, 22);
  ctx.fillStyle = 'rgba(20, 9, 20, 0.90)';
  ctx.fill();
  ctx.restore();

  // Glass border
  createRoundedRectPath(ctx, 14, 18, 292, 78, 22);
  ctx.strokeStyle = tintHex;
  ctx.lineWidth = isSurge ? 4.5 : 3;
  ctx.stroke();

  // Left queue pill badge
  createRoundedRectPath(ctx, 26, 30, 82, 54, 16);
  ctx.fillStyle = tintHex + '2E';
  ctx.fill();
  ctx.strokeStyle = tintHex + 'AA';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = tintHex;
  ctx.font = '700 28px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(minutesLabel, 67, 58);

  // Shop name
  ctx.fillStyle = '#FFF4FA';
  ctx.font = '600 22px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(shortLabel(name, 14), 120, 46);

  // Sub-caption
  ctx.fillStyle = isSurge ? '#FF7A72' : '#D3B3C7';
  ctx.font = '600 15px Inter, system-ui, sans-serif';
  ctx.fillText(isSurge ? 'SURGE QUEUE' : hasOffer ? 'FLASH OFFER' : 'TAP FOR MENU', 120, 72);

  // Offer badge chip in top-right corner
  if (hasOffer) {
    ctx.save();
    ctx.shadowColor = color.amber;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(294, 24, 20, 0, Math.PI * 2);
    ctx.fillStyle = color.amber;
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#1A0B14';
    ctx.font = '800 24px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚡', 294, 25);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createStageBadgeTexture(name: string, highlighted: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 84;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const border = highlighted ? '#FF9ACB' : '#FFC4E1';
  ctx.save();
  ctx.shadowColor = '#FF69B4';
  ctx.shadowBlur = highlighted ? 22 : 12;
  createRoundedRectPath(ctx, 14, 14, 332, 56, 28);
  ctx.fillStyle = highlighted ? 'rgba(64, 18, 52, 0.94)' : 'rgba(26, 11, 24, 0.88)';
  ctx.fill();
  ctx.restore();

  createRoundedRectPath(ctx, 14, 14, 332, 56, 28);
  ctx.strokeStyle = border;
  ctx.lineWidth = highlighted ? 4 : 2.5;
  ctx.stroke();

  ctx.fillStyle = '#FF9ACB';
  ctx.font = '700 26px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('♫', 34, 43);

  ctx.fillStyle = '#FFF4FA';
  ctx.font = '700 22px Inter, system-ui, sans-serif';
  ctx.fillText(shortLabel(name, 20).toUpperCase(), 68, 43);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPoiBadgeTexture(category: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 112;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 112, 112);

  const isUrgent = category === 'first_aid' || category === 'security';
  const tint = isUrgent ? color.crimson : color.cyan;

  ctx.save();
  ctx.shadowColor = tint;
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.arc(56, 56, 38, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(22, 10, 22, 0.92)';
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(56, 56, 38, 0, Math.PI * 2);
  ctx.strokeStyle = tint;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = tint;
  ctx.font = '800 32px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const symbol =
    category === 'first_aid'
      ? '+'
      : category === 'water'
        ? '💧'
        : category === 'toilets'
          ? 'WC'
          : category === 'shuttle_stop'
            ? 'S'
            : category === 'rideshare'
              ? 'R'
              : '!';
  ctx.fillText(symbol, 56, 58);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createHereBadgeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 72;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 72);

  ctx.save();
  ctx.shadowColor = color.accent;
  ctx.shadowBlur = 16;
  createRoundedRectPath(ctx, 16, 12, 224, 48, 24);
  ctx.fillStyle = color.accent;
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#2A0A1F';
  ctx.font = '800 22px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('● YOU ARE HERE', 128, 37);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface FlyToState {
  startTime: number;
  duration: number;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
}

interface SurgePulseEntry {
  mesh: THREE.Mesh;
  baseScale: number;
}

interface FloatEntry {
  obj: THREE.Object3D;
  baseY: number;
  phase: number;
}

interface RouteAnimState {
  key: string;
  startTime: number;
  coreGeo: THREE.TubeGeometry;
  glowGeo: THREE.TubeGeometry;
  curve: THREE.CatmullRomCurve3;
  orbs: THREE.Mesh[];
  destRing: THREE.Mesh;
}

export interface Map3DController {
  updateOverlays: (state: Map3DOverlayState) => void;
  flyToWorld: (wx: number, wz: number, height?: number) => void;
  zoomBy: (factor: number) => void;
  resetView: () => void;
  dispose: () => void;
}

export async function mountMap3DEngine(
  container: HTMLDivElement,
  initialState: Map3DOverlayState,
  onSelect: (target: MapTarget) => void,
): Promise<Map3DController> {
  const width = Math.max(container.clientWidth, 300);
  const height = Math.max(container.clientHeight, 300);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(color.canvas);
  scene.fog = new THREE.FogExp2(0x120812, 0.00048);

  const camera = new THREE.PerspectiveCamera(40, width / height, 2, 2200);
  camera.position.set(
    DEFAULT_CAMERA_TARGET[0] + DEFAULT_CAMERA_OFFSET[0],
    DEFAULT_CAMERA_TARGET[1] + DEFAULT_CAMERA_OFFSET[1],
    DEFAULT_CAMERA_TARGET[2] + DEFAULT_CAMERA_OFFSET[2],
  );

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.touchAction = 'none';
  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  // Night lighting + pink rim light
  const hemi = new THREE.HemisphereLight(0xc49bde, 0x1d0b1a, 0.95);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffeaf5, 1.15);
  keyLight.position.set(-140, 420, 180);
  scene.add(keyLight);

  const pinkRim = new THREE.DirectionalLight(0xff4fa3, 1.65);
  pinkRim.position.set(280, 190, -240);
  scene.add(pinkRim);

  const arenaGlow = new THREE.PointLight(0xff7ec3, 160, 260, 1.6);
  arenaGlow.position.set(34, 34, 102);
  scene.add(arenaGlow);

  const centralStageGlow = new THREE.PointLight(0xff69b4, 140, 240, 1.6);
  centralStageGlow.position.set(226, 34, -130);
  scene.add(centralStageGlow);

  // Orbit controls clamped so the venue never leaves the screen
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(DEFAULT_CAMERA_TARGET[0], DEFAULT_CAMERA_TARGET[1], DEFAULT_CAMERA_TARGET[2]);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minPolarAngle = 0.08; // nearly straight top-down allowed
  controls.maxPolarAngle = 1.15; // tilt down to inspect 3D landmarks, never under ground
  controls.minDistance = 110;
  controls.maxDistance = 820;
  controls.screenSpacePanning = false;
  controls.update();

  // Load cached GLB model
  const venueModel = await loadVenueModelCached();
  scene.add(venueModel);

  // Dynamic overlay groups (rebuilt on state change without touching venueModel)
  const overlayGroup = new THREE.Group();
  scene.add(overlayGroup);

  const routeGroup = new THREE.Group();
  scene.add(routeGroup);

  let clickableObjects: THREE.Object3D[] = [];
  let surgePulses: SurgePulseEntry[] = [];
  let floatEntries: FloatEntry[] = [];
  let beaconRings: THREE.Mesh[] = [];
  let routeAnim: RouteAnimState | null = null;
  let currentRouteKey = '';
  let flyTo: FlyToState | null = null;
  const disposableTextures: THREE.Texture[] = [];
  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableMaterials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMaterials.push(m);
    return m;
  };

  function clearGroup(group: THREE.Group): void {
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }
  }

  function disposeTrackedOverlayResources(): void {
    for (const t of disposableTextures.splice(0)) t.dispose();
    for (const g of disposableGeometries.splice(0)) g.dispose();
    for (const m of disposableMaterials.splice(0)) m.dispose();
  }

  function rebuildRoute(route: Map3DOverlayState['route']): void {
    const nextKey = route ? route.key : '';
    if (nextKey === currentRouteKey) return;
    currentRouteKey = nextKey;
    clearGroup(routeGroup);
    routeAnim = null;

    if (!route || route.points.length < 2) return;

    const pts = route.points.map(([wx, wz]) => new THREE.Vector3(wx, 4.0, wz));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.25);
    const tubularSegments = Math.max(48, pts.length * 24);

    // Core glowing pink tube
    const coreGeo = new THREE.TubeGeometry(curve, tubularSegments, 2.2, 8, false);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffb3da,
      transparent: true,
      opacity: 0.96,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreGeo.setDrawRange(0, 0);
    routeGroup.add(coreMesh);

    // Additive outer pink aura tube
    const glowGeo = new THREE.TubeGeometry(curve, tubularSegments, 5.2, 8, false);
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xff4fa3,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glowMesh = new THREE.Mesh(glowGeo, glowMat);
    glowGeo.setDrawRange(0, 0);
    routeGroup.add(glowMesh);

    // Animated directional orbs flowing along the path
    const orbs: THREE.Mesh[] = [];
    const orbGeo = new THREE.SphereGeometry(3.4, 12, 12);
    const orbMat = new THREE.MeshBasicMaterial({ color: 0xfff0f8 });
    for (let i = 0; i < 5; i += 1) {
      const orb = new THREE.Mesh(orbGeo, orbMat);
      orb.position.copy(pts[0]);
      routeGroup.add(orb);
      orbs.push(orb);
    }

    // Destination reticle
    const endPt = pts[pts.length - 1];
    const destRingGeo = new THREE.RingGeometry(9, 13.5, 32);
    const destRingMat = new THREE.MeshBasicMaterial({
      color: 0xff9acb,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    const destRing = new THREE.Mesh(destRingGeo, destRingMat);
    destRing.rotation.x = -Math.PI / 2;
    destRing.position.set(endPt.x, 1.8, endPt.z);
    routeGroup.add(destRing);

    routeAnim = {
      key: nextKey,
      startTime: performance.now(),
      coreGeo,
      glowGeo,
      curve,
      orbs,
      destRing,
    };

    // Smoothly frame the midpoint of the route
    const mid = curve.getPoint(0.5);
    const span = pts[0].distanceTo(endPt);
    flyToWorld(mid.x, mid.z, Math.max(220, Math.min(460, span * 1.45)));
  }

  function updateOverlays(state: Map3DOverlayState): void {
    clearGroup(overlayGroup);
    disposeTrackedOverlayResources();
    clickableObjects = [];
    surgePulses = [];
    floatEntries = [];
    beaconRings = [];

    // 1. Zones & Stages + Current-Zone Beacon
    for (const zone of state.zones) {
      const group = new THREE.Group();
      group.position.set(zone.wx, 0, zone.wz);

      const isHighlightedStage = zone.isStage && state.highlightStages;
      const ringRadius = zone.isStage ? 20 : 12;
      const ringColor = zone.isCurrent || isHighlightedStage ? 0xff9acb : 0xc97fb2;

      const baseRing = new THREE.Mesh(
        trackGeo(new THREE.RingGeometry(ringRadius - 2.2, ringRadius, 36)),
        trackMat(
          new THREE.MeshBasicMaterial({
            color: ringColor,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: zone.isCurrent || zone.isStage ? 0.85 : 0.45,
          }),
        ),
      );
      baseRing.rotation.x = -Math.PI / 2;
      baseRing.position.y = 1.1;
      group.add(baseRing);

      // Generous invisible tap target
      const hitMesh = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(zone.isStage ? 24 : 16, 12, 12)),
        trackMat(new THREE.MeshBasicMaterial({ visible: false })),
      );
      hitMesh.position.y = zone.isStage ? 18 : 10;
      hitMesh.userData = { target: { kind: 'zone', id: zone.id } satisfies MapTarget };
      group.add(hitMesh);
      clickableObjects.push(hitMesh);

      if (zone.isStage) {
        // Holographic stage marquee floating above stage roof
        const stem = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.45, 0.45, 28, 6)),
          trackMat(
            new THREE.MeshBasicMaterial({
              color: 0xff9acb,
              transparent: true,
              opacity: 0.65,
            }),
          ),
        );
        stem.position.y = 14;
        group.add(stem);

        const tex = createStageBadgeTexture(zone.name, isHighlightedStage);
        disposableTextures.push(tex);
        const sprite = new THREE.Sprite(
          trackMat(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })),
        );
        sprite.position.y = 32;
        sprite.scale.set(62, 14.5, 1);
        sprite.userData = { target: { kind: 'zone', id: zone.id } satisfies MapTarget };
        group.add(sprite);
        clickableObjects.push(sprite);
        floatEntries.push({ obj: sprite, baseY: 32, phase: zone.wx * 0.03 });
      }

      if (zone.isCurrent) {
        // "You are here" pulsing sonar rings + vertical neon light pillar + badge
        for (let i = 0; i < 2; i += 1) {
          const pulse = new THREE.Mesh(
            trackGeo(new THREE.RingGeometry(10, 13.5, 36)),
            trackMat(
              new THREE.MeshBasicMaterial({
                color: 0xff9acb,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.75,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
              }),
            ),
          );
          pulse.rotation.x = -Math.PI / 2;
          pulse.position.y = 1.5;
          pulse.userData = { phaseOffset: i * 0.5 };
          group.add(pulse);
          beaconRings.push(pulse);
        }

        const beam = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(2.8, 7.5, 42, 16, 1, true)),
          trackMat(
            new THREE.MeshBasicMaterial({
              color: 0xff9acb,
              transparent: true,
              opacity: 0.24,
              side: THREE.DoubleSide,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            }),
          ),
        );
        beam.position.y = 21;
        group.add(beam);

        const hereTex = createHereBadgeTexture();
        disposableTextures.push(hereTex);
        const hereSprite = new THREE.Sprite(
          trackMat(new THREE.SpriteMaterial({ map: hereTex, transparent: true, depthTest: false })),
        );
        hereSprite.position.y = 44;
        hereSprite.scale.set(44, 12.5, 1);
        hereSprite.userData = { target: { kind: 'zone', id: zone.id } satisfies MapTarget };
        group.add(hereSprite);
        clickableObjects.push(hereSprite);
        floatEntries.push({ obj: hereSprite, baseY: 44, phase: 0 });
      }

      overlayGroup.add(group);
    }

    // 2. Vendor pins (holographic floating shop cards + queue rings + surge pulse + ⚡ offer)
    for (const vendor of state.vendors) {
      const group = new THREE.Group();
      group.position.set(vendor.wx, 0, vendor.wz);

      const tintHex = queueColor[vendor.level];
      const tintNum = new THREE.Color(tintHex).getHex();
      const isSurge = vendor.level === 'surge';
      const opacity = vendor.isOpen ? 1 : 0.4;

      // Ground queue ring
      const ring = new THREE.Mesh(
        trackGeo(new THREE.RingGeometry(7.2, isSurge ? 11.2 : 9.8, 32)),
        trackMat(
          new THREE.MeshBasicMaterial({
            color: tintNum,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.9 * opacity,
          }),
        ),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 1.3;
      group.add(ring);

      if (isSurge && vendor.isOpen) {
        const pulseRing = new THREE.Mesh(
          trackGeo(new THREE.RingGeometry(10, 13.5, 32)),
          trackMat(
            new THREE.MeshBasicMaterial({
              color: tintNum,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.8,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            }),
          ),
        );
        pulseRing.rotation.x = -Math.PI / 2;
        pulseRing.position.y = 1.45;
        group.add(pulseRing);
        surgePulses.push({ mesh: pulseRing, baseScale: 1 });
      }

      // Holographic vertical tether from shop to floating UI card
      const stem = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.4, 0.85, 20, 8)),
        trackMat(
          new THREE.MeshBasicMaterial({
            color: tintNum,
            transparent: true,
            opacity: 0.65 * opacity,
          }),
        ),
      );
      stem.position.y = 10;
      group.add(stem);

      // Glowing shop UI card sprite
      const cardTex = createShopCardTexture(vendor.name, vendor.minutesLabel, tintHex, isSurge, vendor.hasOffer);
      disposableTextures.push(cardTex);
      const cardSprite = new THREE.Sprite(
        trackMat(
          new THREE.SpriteMaterial({
            map: cardTex,
            transparent: true,
            opacity,
            depthTest: false,
          }),
        ),
      );
      cardSprite.position.y = 24;
      cardSprite.scale.set(48, 16.8, 1);
      group.add(cardSprite);
      floatEntries.push({ obj: cardSprite, baseY: 24, phase: (vendor.wx + vendor.wz) * 0.04 });

      if (vendor.isOpen) {
        const target: MapTarget = { kind: 'vendor', id: vendor.id };
        cardSprite.userData = { target };
        clickableObjects.push(cardSprite);

        const hitMesh = new THREE.Mesh(
          trackGeo(new THREE.SphereGeometry(16, 10, 10)),
          trackMat(new THREE.MeshBasicMaterial({ visible: false })),
        );
        hitMesh.position.y = 14;
        hitMesh.userData = { target };
        group.add(hitMesh);
        clickableObjects.push(hitMesh);
      }

      overlayGroup.add(group);
    }

    // 3. POI pins
    for (const poi of state.pois) {
      const group = new THREE.Group();
      group.position.set(poi.wx, 0, poi.wz);

      const isUrgent = poi.category === 'first_aid' || poi.category === 'security';
      const tintNum = new THREE.Color(isUrgent ? color.crimson : color.cyan).getHex();

      const ring = new THREE.Mesh(
        trackGeo(new THREE.RingGeometry(4.5, 6.8, 24)),
        trackMat(
          new THREE.MeshBasicMaterial({
            color: tintNum,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.78,
          }),
        ),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 1.2;
      group.add(ring);

      const stem = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.3, 0.3, 14, 6)),
        trackMat(new THREE.MeshBasicMaterial({ color: tintNum, transparent: true, opacity: 0.55 })),
      );
      stem.position.y = 7;
      group.add(stem);

      const poiTex = createPoiBadgeTexture(poi.category);
      disposableTextures.push(poiTex);
      const sprite = new THREE.Sprite(
        trackMat(new THREE.SpriteMaterial({ map: poiTex, transparent: true, depthTest: false })),
      );
      sprite.position.y = 16;
      sprite.scale.set(17, 17, 1);
      const target: MapTarget = { kind: 'poi', id: poi.id };
      sprite.userData = { target };
      group.add(sprite);
      clickableObjects.push(sprite);
      floatEntries.push({ obj: sprite, baseY: 16, phase: poi.wz * 0.05 });

      overlayGroup.add(group);
    }

    // 4. Route tube
    rebuildRoute(state.route);
  }

  function flyToWorld(wx: number, wz: number, height = 240): void {
    const [cx, cz] = clampTargetXZ(wx, wz);
    const toTarget = new THREE.Vector3(cx, 0, cz);
    // Keep top-down perspective while zooming into the target
    const toPos = new THREE.Vector3(cx, height, cz + height * 0.36);
    flyTo = {
      startTime: performance.now(),
      duration: 600,
      fromTarget: controls.target.clone(),
      toTarget,
      fromPos: camera.position.clone(),
      toPos,
    };
  }

  function zoomBy(factor: number): void {
    flyTo = null;
    const offset = camera.position.clone().sub(controls.target);
    const nextLen = Math.max(controls.minDistance, Math.min(controls.maxDistance, offset.length() * factor));
    offset.setLength(nextLen);
    camera.position.copy(controls.target).add(offset);
    controls.update();
  }

  function resetView(): void {
    flyTo = {
      startTime: performance.now(),
      duration: 600,
      fromTarget: controls.target.clone(),
      toTarget: new THREE.Vector3(...DEFAULT_CAMERA_TARGET),
      fromPos: camera.position.clone(),
      toPos: new THREE.Vector3(
        DEFAULT_CAMERA_TARGET[0] + DEFAULT_CAMERA_OFFSET[0],
        DEFAULT_CAMERA_TARGET[1] + DEFAULT_CAMERA_OFFSET[1],
        DEFAULT_CAMERA_TARGET[2] + DEFAULT_CAMERA_OFFSET[2],
      ),
    };
  }

  // Cancel fly-to when user grabs the camera
  const onControlStart = () => {
    flyTo = null;
  };
  controls.addEventListener('start', onControlStart);

  // Tap raycasting (ignore drags > 8 px)
  const raycaster = new THREE.Raycaster();
  const pointerDown = { x: 0, y: 0 };
  const onPointerDown = (e: PointerEvent) => {
    pointerDown.x = e.clientX;
    pointerDown.y = e.clientY;
  };
  const onPointerUp = (e: PointerEvent) => {
    const dx = e.clientX - pointerDown.x;
    const dy = e.clientY - pointerDown.y;
    if (dx * dx + dy * dy > 64) return;

    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, camera);

    const hits = raycaster.intersectObjects(clickableObjects, false);
    if (hits.length > 0) {
      const target = hits[0].object.userData?.target as MapTarget | undefined;
      if (target) {
        onSelect(target);
        return;
      }
    }

    // Future-proof: also check named GLB nodes zone_<id>, vendor_<id>, poi_<id>
    const sceneHits = raycaster.intersectObject(venueModel, true);
    for (const hit of sceneHits) {
      let curr: THREE.Object3D | null = hit.object;
      while (curr) {
        const resolved = resolveTargetFromName(curr.name);
        if (resolved) {
          onSelect(resolved);
          return;
        }
        curr = curr.parent;
      }
    }
  };
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointerup', onPointerUp);

  // Resize observer
  const resizeObserver = new ResizeObserver(() => {
    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });
  resizeObserver.observe(container);

  // Build initial overlays
  updateOverlays(initialState);

  // Animation loop
  let rafId = 0;
  let disposed = false;

  const animate = (now: number) => {
    if (disposed) return;
    rafId = requestAnimationFrame(animate);
    const t = now * 0.001;

    // 1. Smooth 600ms cubic ease-in-out fly-to
    if (flyTo) {
      const raw = Math.min(1, (now - flyTo.startTime) / flyTo.duration);
      const ease = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
      controls.target.lerpVectors(flyTo.fromTarget, flyTo.toTarget, ease);
      camera.position.lerpVectors(flyTo.fromPos, flyTo.toPos, ease);
      if (raw >= 1) flyTo = null;
    }

    // 2. Clamp orbit target so venue never leaves screen
    controls.update();
    const [cx, cz] = clampTargetXZ(controls.target.x, controls.target.z);
    if (cx !== controls.target.x || cz !== controls.target.z) {
      const dx = cx - controls.target.x;
      const dz = cz - controls.target.z;
      controls.target.set(cx, 0, cz);
      camera.position.x += dx;
      camera.position.z += dz;
    }

    // 3. Surge pulsing waves
    for (const entry of surgePulses) {
      const cycle = (t * 1.15) % 1;
      const scale = entry.baseScale + cycle * 1.4;
      entry.mesh.scale.set(scale, scale, 1);
      const mat = entry.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - cycle) * 0.85;
    }

    // 4. Current-zone sonar beacon
    for (const ring of beaconRings) {
      const offset = (ring.userData?.phaseOffset as number) ?? 0;
      const cycle = (t * 0.75 + offset) % 1;
      const scale = 0.7 + cycle * 2.1;
      ring.scale.set(scale, scale, 1);
      const mat = ring.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - cycle) * 0.8;
    }

    // 5. Gentle floating hover on holographic UI cards
    for (const item of floatEntries) {
      item.obj.position.y = item.baseY + Math.sin(t * 2.0 + item.phase) * 1.1;
    }

    // 6. Route draw-on animation + flowing direction orbs
    if (routeAnim) {
      const drawProgress = Math.min(1, (now - routeAnim.startTime) / 700);
      const totalCore = routeAnim.coreGeo.index ? routeAnim.coreGeo.index.count : 0;
      const totalGlow = routeAnim.glowGeo.index ? routeAnim.glowGeo.index.count : 0;
      routeAnim.coreGeo.setDrawRange(0, Math.floor(totalCore * drawProgress));
      routeAnim.glowGeo.setDrawRange(0, Math.floor(totalGlow * drawProgress));

      const orbCount = routeAnim.orbs.length;
      for (let i = 0; i < orbCount; i += 1) {
        const u = (t * 0.28 + i / orbCount) % 1;
        routeAnim.orbs[i].visible = u <= drawProgress;
        if (u <= drawProgress) {
          routeAnim.orbs[i].position.copy(routeAnim.curve.getPointAt(u));
        }
      }
      routeAnim.destRing.rotation.z = t * 1.2;
      const pulse = 1 + Math.sin(t * 4) * 0.12;
      routeAnim.destRing.scale.set(pulse, pulse, 1);
    }

    renderer.render(scene, camera);
  };
  rafId = requestAnimationFrame(animate);

  return {
    updateOverlays,
    flyToWorld,
    zoomBy,
    resetView,
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      // Detach cached venueModel so it stays intact for next 3D mount
      scene.remove(venueModel);
      disposeTrackedOverlayResources();
      clearGroup(overlayGroup);
      clearGroup(routeGroup);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
