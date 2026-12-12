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
import { LABEL_JS, LABEL_SCREEN_HEIGHT } from './labelTextures';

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

type LabelKind = 'vendor' | 'chip' | 'stage' | 'poi' | 'here' | 'exit' | 'place';
interface LabelEntry { full: THREE.Sprite; compact?: THREE.Sprite; pinned?: boolean; priority: number }
// Same label code as the phone WebView (labelTextures.ts), evaluated once here.
// typeof guards: during a live reload this file can run against an older LABEL_JS that lacks a newer helper;
// the map then skips that helper instead of crashing.
const labelApi = new Function(`${LABEL_JS}; const pick = (name) => { try { return eval(name); } catch { return () => {}; } };
  return { sfLabel, sfDeclutter, sfFade, sfYouMarker: pick('sfYouMarker'), sfYouAnimate: pick('sfYouAnimate') };`)() as {
  sfLabel: (kind: LabelKind, options: Record<string, unknown>) => { canvas: HTMLCanvasElement; aspect: number };
  sfDeclutter: (entries: LabelEntry[], camera: THREE.Camera, w: number, h: number, three: typeof THREE, far: boolean) => void;
  sfFade: (entries: LabelEntry[], dt: number) => void;
  sfYouMarker: (three: typeof THREE, group: THREE.Group, rings: THREE.Mesh[]) => void;
  sfYouAnimate: (t: number) => void;
};
const sfLabel = labelApi.sfLabel;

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
  let labelEntries: LabelEntry[] = [];
  let declutterDue = 0;
  let lastFrame = 0;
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

  function labelSprite(kind: LabelKind, options: Record<string, unknown>, height: number, y: number): THREE.Sprite {
    const { canvas, aspect } = sfLabel(kind, options);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    disposableTextures.push(tex);
    // sizeAttenuation false: the label keeps the same on-screen size at every zoom level.
    const sprite = new THREE.Sprite(trackMat(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, sizeAttenuation: false })));
    sprite.center.set(0.5, 0);
    sprite.scale.set(height * aspect, height, 1);
    sprite.position.y = y;
    sprite.renderOrder = 10;
    sprite.userData = { baseOpacity: 1, targetOpacity: 1 };
    (sprite.material as THREE.SpriteMaterial).opacity = 0; // fades in (sfFade)
    return sprite;
  }

  function rebuildRoute(route: Map3DOverlayState['route']): void {
    const nextKey = route ? `${route.key}|${route.color}` : '';
    if (nextKey === currentRouteKey) return;
    currentRouteKey = nextKey;
    clearGroup(routeGroup);
    routeAnim = null;

    if (!route || route.points.length < 2) return;

    const pts = route.points.map(([wx, wz]) => new THREE.Vector3(wx, 3.2, wz));
    // Low tension: the dense walkway polyline already has the right shape; the curve only rounds corners.
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.1);
    const tubularSegments = Math.min(1200, Math.max(64, pts.length * 4));

    // The coloured core rides 1.8 m higher than the white casing so it shows on top from any angle.
    const coreCurve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x, p.y + 1.8, p.z)), false, 'centripetal', 0.1);
    const coreGeo = new THREE.TubeGeometry(coreCurve, tubularSegments, 2.4, 8, false);
    const coreMesh = new THREE.Mesh(coreGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(route.color) }));
    coreGeo.setDrawRange(0, 0);
    coreMesh.renderOrder = 3;
    routeGroup.add(coreMesh);

    // White casing under the coloured core, like a printed map route (no additive glow).
    const glowGeo = new THREE.TubeGeometry(curve, tubularSegments, 3.8, 8, false);
    const casing = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    glowGeo.setDrawRange(0, 0);
    casing.renderOrder = 2;
    routeGroup.add(casing);

    const orbs: THREE.Mesh[] = [];
    const orbGeo = new THREE.SphereGeometry(2.6, 12, 12);
    const orbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let i = 0; i < 6; i += 1) {
      const orb = new THREE.Mesh(orbGeo, orbMat);
      orb.position.copy(pts[0]);
      routeGroup.add(orb);
      orbs.push(orb);
    }

    const endPt = pts[pts.length - 1];
    const destRing = new THREE.Mesh(
      new THREE.RingGeometry(7, 10.5, 32),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(route.color), side: THREE.DoubleSide, transparent: true, opacity: 0.95 }),
    );
    destRing.rotation.x = -Math.PI / 2;
    destRing.position.set(endPt.x, 1.8, endPt.z);
    routeGroup.add(destRing);

    routeAnim = { key: nextKey, startTime: performance.now(), coreGeo, glowGeo, curve: coreCurve, orbs, destRing };

    const box = new THREE.Box3().setFromPoints(pts);
    const mid = box.getCenter(new THREE.Vector3());
    const span = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
    flyToWorld(mid.x, mid.z, Math.max(200, Math.min(560, span * 1.6)));
  }

  function updateOverlays(state: Map3DOverlayState): void {
    clearGroup(overlayGroup);
    disposeTrackedOverlayResources();
    clickableObjects = [];
    surgePulses = [];
    floatEntries = [];
    beaconRings = [];
    const H = LABEL_SCREEN_HEIGHT;
    const entries: LabelEntry[] = [];
    const add = (entry: LabelEntry) => entries.push(entry);

    for (const zone of state.zones) {
      const group = new THREE.Group();
      group.position.set(zone.wx, 0, zone.wz);
      const isHighlightedStage = zone.isStage && state.highlightStages;

      const hitMesh = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(zone.isStage ? 24 : 16, 12, 12)),
        trackMat(new THREE.MeshBasicMaterial({ visible: false })),
      );
      hitMesh.position.y = zone.isStage ? 18 : 10;
      hitMesh.userData = { target: { kind: 'zone', id: zone.id } satisfies MapTarget };
      group.add(hitMesh);
      clickableObjects.push(hitMesh);

      if (zone.isStage) {
        const sprite = labelSprite('stage', { name: zone.name, highlighted: isHighlightedStage }, H.stage, 22);
        sprite.userData = { ...sprite.userData, target: { kind: 'zone', id: zone.id } satisfies MapTarget };
        group.add(sprite);
        clickableObjects.push(sprite);
        add({ full: sprite, pinned: true, priority: 80 });
      }

      if (zone.isCurrent) {
        labelApi.sfYouMarker(THREE, group, beaconRings);
        add({ full: group.add(labelSprite('here', {}, H.here, 36)).children.at(-1) as THREE.Sprite, pinned: true, priority: 90 });
      }
      overlayGroup.add(group);
    }

    for (const vendor of state.vendors) {
      const group = new THREE.Group();
      group.position.set(vendor.wx, 0, vendor.wz);
      const tintHex = queueColor[vendor.level];
      const tintNum = new THREE.Color(tintHex).getHex();
      const isSurge = vendor.level === 'surge';

      const ring = new THREE.Mesh(
        trackGeo(new THREE.RingGeometry(4.5, 6.8, 32)),
        trackMat(new THREE.MeshBasicMaterial({ color: tintNum, side: THREE.DoubleSide, transparent: true, opacity: vendor.isOpen ? 0.95 : 0.4 })),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 1.3;
      group.add(ring);

      if (isSurge && vendor.isOpen) {
        const pulseRing = new THREE.Mesh(
          trackGeo(new THREE.RingGeometry(7, 9.5, 32)),
          trackMat(new THREE.MeshBasicMaterial({ color: tintNum, side: THREE.DoubleSide, transparent: true, opacity: 0.8, depthWrite: false })),
        );
        pulseRing.rotation.x = -Math.PI / 2;
        pulseRing.position.y = 1.45;
        group.add(pulseRing);
        surgePulses.push({ mesh: pulseRing, baseScale: 1 });
      }

      const opts = { name: vendor.name, minutes: vendor.minutesLabel, tint: tintHex, level: vendor.level, offer: vendor.hasOffer };
      const card = labelSprite('vendor', opts, H.vendor, 3);
      const chip = labelSprite('chip', opts, H.chip, 3);
      const base = vendor.isOpen ? 1 : 0.45;
      card.userData.baseOpacity = base;
      chip.userData.baseOpacity = base;
      group.add(card, chip);

      if (vendor.isOpen) {
        const target: MapTarget = { kind: 'vendor', id: vendor.id };
        card.userData.target = target;
        chip.userData.target = target;
        clickableObjects.push(card, chip);
        const hitMesh = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(12, 10, 10)), trackMat(new THREE.MeshBasicMaterial({ visible: false })));
        hitMesh.position.y = 6;
        hitMesh.userData = { target };
        group.add(hitMesh);
        clickableObjects.push(hitMesh);
      }
      // Busier or discounted stands win the space when labels collide.
      add({ full: card, compact: chip, priority: 50 + (vendor.isOpen ? 5 : 0) + (isSurge ? 4 : 0) + (vendor.hasOffer ? 3 : 0) });
      overlayGroup.add(group);
    }

    for (const poi of state.pois) {
      const group = new THREE.Group();
      group.position.set(poi.wx, 0, poi.wz);
      const sprite = labelSprite('poi', { category: poi.category, staff: !!poi.staff }, H.poi, 2);
      const target: MapTarget = { kind: poi.staff && !poi.id.startsWith('fa_') && !poi.id.startsWith('sec_') ? 'official' : 'poi', id: poi.id };
      sprite.userData.target = target;
      group.add(sprite);
      clickableObjects.push(sprite);
      add({ full: sprite, priority: poi.staff ? 85 : poi.category === 'first_aid' ? 40 : 20 });
      overlayGroup.add(group);
    }

    for (const place of state.places ?? []) {
      const group = new THREE.Group();
      group.position.set(place.wx, 0, place.wz);
      const sprite = labelSprite('place', { tint: place.tint, badge: place.badge, brand: place.brand }, H.place, 2);
      sprite.userData.target = { kind: 'official', id: place.id } satisfies MapTarget;
      group.add(sprite);
      clickableObjects.push(sprite);
      add({ full: sprite, priority: place.brand ? 18 : 10 });
      overlayGroup.add(group);
    }

    for (const exit of state.exits) {
      const group = new THREE.Group();
      group.position.set(exit.wx, 0, exit.wz);
      const sprite = labelSprite('exit', { name: exit.name }, H.exit, 6);
      group.add(sprite);
      add({ full: sprite, pinned: true, priority: 95 });
      overlayGroup.add(group);
    }

    labelEntries = entries.sort((a, b) => b.priority - a.priority);
    declutterDue = 0;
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

    // 4. Current-zone sonar beacon and the floating "you" crystal
    labelApi.sfYouAnimate(t);
    for (const ring of beaconRings) {
      const offset = (ring.userData?.phaseOffset as number) ?? 0;
      const cycle = (t * 0.75 + offset) % 1;
      const scale = 0.7 + cycle * 2.1;
      ring.scale.set(scale, scale, 1);
      const mat = ring.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - cycle) * 0.8;
    }

    // 5. Declutter labels (every 4th frame) and ease their opacity
    const dt = lastFrame ? Math.min(0.1, (now - lastFrame) / 1000) : 0.016;
    lastFrame = now;
    if (declutterDue-- <= 0) {
      declutterDue = 3;
      const far = camera.position.distanceTo(controls.target) > 430;
      labelApi.sfDeclutter(labelEntries, camera, container.clientWidth, container.clientHeight, THREE, far);
    }
    labelApi.sfFade(labelEntries, dt);

    // (legacy) floating hover, unused now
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
