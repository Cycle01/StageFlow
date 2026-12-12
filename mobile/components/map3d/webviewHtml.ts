import { color, queueColor } from '../../theme/tokens';
import {
  DEFAULT_CAMERA_OFFSET,
  DEFAULT_CAMERA_TARGET,
  VENUE_TARGET_BOUNDS,
} from './coords';
import { LABEL_JS, LABEL_SCREEN_HEIGHT } from './labelTextures';
import { THREE_BUNDLE_JS } from './assets/threeBundle';

/**
 * Builds the self-contained HTML page executed inside react-native-webview on
 * iOS/Android Expo Go. Why WebView instead of expo-gl?
 * Both beach_map.glb and beach_map_lite.glb require KHR_draco_mesh_compression,
 * whose decoder needs WebAssembly + Web Workers (unavailable in Hermes/Expo Go).
 * WebView provides hardware-accelerated WebGL2 + WASM + 60fps native touch orbit
 * in store Expo Go with zero custom native modules.
 */
export function buildMap3DWebViewHtml(): string {
  const cfg = JSON.stringify({
    canvasColor: color.canvas,
    accent: color.accent,
    amber: color.amber,
    cyan: color.cyan,
    crimson: color.crimson,
    queueColor,
    defaultTarget: DEFAULT_CAMERA_TARGET,
    defaultOffset: DEFAULT_CAMERA_OFFSET,
    bounds: VENUE_TARGET_BOUNDS,
  });

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<style>
  html, body, #root { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: ${color.canvas}; touch-action: none; }
  canvas { display: block; width: 100%; height: 100%; touch-action: none; }
</style>
</head>
<body>
<div id="root"></div>
<script>${THREE_BUNDLE_JS}</script>
<script>
// three.js is inlined above (assets/threeBundle.ts), so the phone 3D map works offline.
const { THREE, OrbitControls, GLTFLoader, DRACOLoader } = window.__THREE;

const CFG = ${cfg};
const post = (msg) => {
  if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
    window.ReactNativeWebView.postMessage(JSON.stringify(msg));
  }
};

function b64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function clampXZ(x, z) {
  return [
    Math.max(CFG.bounds.minX, Math.min(CFG.bounds.maxX, x)),
    Math.max(CFG.bounds.minZ, Math.min(CFG.bounds.maxZ, z)),
  ];
}

${LABEL_JS}
const LABEL_H = ${JSON.stringify(LABEL_SCREEN_HEIGHT)};

const rootEl = document.getElementById('root');
const scene = new THREE.Scene();
scene.background = new THREE.Color(CFG.canvasColor);
scene.fog = new THREE.FogExp2(0x120812, 0.00048);

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 2, 2200);
camera.position.set(
  CFG.defaultTarget[0] + CFG.defaultOffset[0],
  CFG.defaultTarget[1] + CFG.defaultOffset[1],
  CFG.defaultTarget[2] + CFG.defaultOffset[2],
);

// Phones with very dense screens (S22 ≈ 2.6–3×) pay for every pixel: no MSAA there and a lower render scale.
const DPR = window.devicePixelRatio || 1;
const LOW_END = DPR >= 2.5 || /Android/i.test(navigator.userAgent);
const renderer = new THREE.WebGLRenderer({ antialias: DPR < 2, powerPreference: 'default', stencil: false });
renderer.setPixelRatio(Math.min(DPR, LOW_END ? 1.25 : 1.5));
renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); post({ type: 'error', message: 'webgl_context_lost' }); });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
rootEl.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xc49bde, 0x1d0b1a, 0.95));
const keyLight = new THREE.DirectionalLight(0xffeaf5, 1.15); keyLight.position.set(-140, 420, 180); scene.add(keyLight);
const pinkRim = new THREE.DirectionalLight(0xff4fa3, 1.65); pinkRim.position.set(280, 190, -240); scene.add(pinkRim);
const arenaGlow = new THREE.PointLight(0xff7ec3, 160, 260, 1.6); arenaGlow.position.set(34, 34, 102); scene.add(arenaGlow);
const centralGlow = new THREE.PointLight(0xff69b4, 140, 240, 1.6); centralGlow.position.set(226, 34, -130); scene.add(centralGlow);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(...CFG.defaultTarget);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.minPolarAngle = 0.08; controls.maxPolarAngle = 1.15;
controls.minDistance = 110; controls.maxDistance = 820;
controls.screenSpacePanning = false;
controls.update();

const overlayGroup = new THREE.Group(); scene.add(overlayGroup);
const routeGroup = new THREE.Group(); scene.add(routeGroup);

let venueModel = null, clickable = [], surgePulses = [], floats = [], beaconRings = [], routeAnim = null, currentRouteKey = '', flyTo = null;
let labelEntries = [], declutterDue = 0, lastFrame = 0;

function stylePinkNight(root) {
  const tweaks = {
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
    M_StallPink: { color: 0xff85c0, emissive: 0xff4fa3, emissiveIntensity: 0.28 },
    M_StallMagenta: { color: 0xe6499e, emissive: 0xd9268a, emissiveIntensity: 0.32 },
    M_StallPurple: { color: 0x9b59b6, emissive: 0x6b2f8a, emissiveIntensity: 0.25 },
    M_StallYellow: { color: 0xffc266, emissive: 0xd98a2b, emissiveIntensity: 0.22 },
    M_LED: { color: 0xff9acb, emissive: 0xff62b0, emissiveIntensity: 0.85 },
    M_LEDLime: { color: 0x7fe6d4, emissive: 0x4fd1c5, emissiveIntensity: 0.75 },
  };
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      const tw = m && m.name && tweaks[m.name];
      if (!tw) continue;
      if (tw.color !== undefined && m.color) m.color.setHex(tw.color);
      if (tw.emissive !== undefined && m.emissive) m.emissive.setHex(tw.emissive);
      if (tw.emissiveIntensity !== undefined) m.emissiveIntensity = tw.emissiveIntensity;
      if (tw.roughness !== undefined) m.roughness = tw.roughness;
      if (tw.metalness !== undefined) m.metalness = tw.metalness;
      m.needsUpdate = true;
    }
  });
}

function clearGroup(g) { while (g.children.length) g.remove(g.children[0]); }

function rebuildRoute(route) {
  const nextKey = route ? route.key + '|' + route.color : '';
  if (nextKey === currentRouteKey) return;
  currentRouteKey = nextKey;
  clearGroup(routeGroup);
  routeAnim = null;
  if (!route || route.points.length < 2) return;
  const pts = route.points.map(([wx, wz]) => new THREE.Vector3(wx, 3.2, wz));
  // The points already follow the walkways; low tension only rounds the corners.
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.1);
  const segs = Math.min(1200, Math.max(64, pts.length * 4));
  const coreCurve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x, p.y + 1.8, p.z)), false, 'centripetal', 0.1);
  const coreGeo = new THREE.TubeGeometry(coreCurve, segs, 2.4, 8, false);
  coreGeo.setDrawRange(0, 0);
  const core = new THREE.Mesh(coreGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(route.color) }));
  core.renderOrder = 3; routeGroup.add(core);
  const glowGeo = new THREE.TubeGeometry(curve, segs, 3.8, 8, false);
  glowGeo.setDrawRange(0, 0);
  const casing = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
  casing.renderOrder = 2; routeGroup.add(casing);
  const orbs = [];
  const oGeo = new THREE.SphereGeometry(2.6, 12, 12);
  const oMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (let i = 0; i < 6; i++) { const o = new THREE.Mesh(oGeo, oMat); o.position.copy(pts[0]); routeGroup.add(o); orbs.push(o); }
  const endPt = pts[pts.length - 1];
  const destRing = new THREE.Mesh(new THREE.RingGeometry(7, 10.5, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(route.color), side: THREE.DoubleSide, transparent: true, opacity: 0.95 }));
  destRing.rotation.x = -Math.PI / 2; destRing.position.set(endPt.x, 1.8, endPt.z); routeGroup.add(destRing);
  routeAnim = { startTime: performance.now(), coreGeo, glowGeo, curve: coreCurve, orbs, destRing };
  const box = new THREE.Box3().setFromPoints(pts);
  const mid = box.getCenter(new THREE.Vector3());
  const span = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
  window.__map3d.flyTo(mid.x, mid.z, Math.max(200, Math.min(560, span * 1.6)));
}

function labelSprite(kind, opts, height, y) {
  const made = sfLabel(kind, opts);
  const tex = new THREE.CanvasTexture(made.canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  // sizeAttenuation false: constant on-screen size at every zoom level. Starts transparent and fades in.
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, sizeAttenuation: false, opacity: 0 }));
  sp.center.set(0.5, 0); sp.scale.set(height * made.aspect, height, 1); sp.position.y = y; sp.renderOrder = 10;
  sp.userData = { baseOpacity: 1, targetOpacity: 1 };
  return sp;
}

function updateOverlays(state) {
  clearGroup(overlayGroup);
  clickable = []; surgePulses = []; floats = []; beaconRings = [];
  const H = LABEL_H;
  const entries = [];

  for (const z of state.zones) {
    const g = new THREE.Group(); g.position.set(z.wx, 0, z.wz);
    const hl = z.isStage && state.highlightStages;
    const hit = new THREE.Mesh(new THREE.SphereGeometry(z.isStage ? 24 : 16, 10, 10), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = z.isStage ? 18 : 10; hit.userData = { target: { kind: 'zone', id: z.id } }; g.add(hit); clickable.push(hit);
    if (z.isStage) {
      const sp = labelSprite('stage', { name: z.name, highlighted: hl }, H.stage, 22);
      sp.userData.target = { kind: 'zone', id: z.id }; g.add(sp); clickable.push(sp);
      entries.push({ full: sp, pinned: true, priority: 80 });
    }
    if (z.isCurrent) {
      sfYouMarker(THREE, g, beaconRings);
      const here = labelSprite('here', {}, H.here, 36); g.add(here);
      entries.push({ full: here, pinned: true, priority: 90 });
    }
    overlayGroup.add(g);
  }

  for (const v of state.vendors) {
    const g = new THREE.Group(); g.position.set(v.wx, 0, v.wz);
    const tintHex = CFG.queueColor[v.level] || CFG.queueColor.unknown;
    const tintNum = new THREE.Color(tintHex).getHex();
    const isSurge = v.level === 'surge';
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.5, 6.8, 32), new THREE.MeshBasicMaterial({ color: tintNum, side: THREE.DoubleSide, transparent: true, opacity: v.isOpen ? 0.95 : 0.4 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 1.3; g.add(ring);
    if (isSurge && v.isOpen) {
      const pr = new THREE.Mesh(new THREE.RingGeometry(7, 9.5, 32), new THREE.MeshBasicMaterial({ color: tintNum, side: THREE.DoubleSide, transparent: true, opacity: 0.8, depthWrite: false }));
      pr.rotation.x = -Math.PI / 2; pr.position.y = 1.45; g.add(pr); surgePulses.push({ mesh: pr, baseScale: 1 });
    }
    const opts = { name: v.name, minutes: v.minutesLabel, tint: tintHex, level: v.level, offer: v.hasOffer };
    const card = labelSprite('vendor', opts, H.vendor, 3);
    const chip = labelSprite('chip', opts, H.chip, 3);
    card.userData.baseOpacity = chip.userData.baseOpacity = v.isOpen ? 1 : 0.45;
    g.add(card); g.add(chip);
    if (v.isOpen) {
      const target = { kind: 'vendor', id: v.id };
      card.userData.target = target; chip.userData.target = target; clickable.push(card, chip);
      const hit = new THREE.Mesh(new THREE.SphereGeometry(12, 8, 8), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.y = 6; hit.userData = { target }; g.add(hit); clickable.push(hit);
    }
    entries.push({ full: card, compact: chip, priority: 50 + (v.isOpen ? 5 : 0) + (isSurge ? 4 : 0) + (v.hasOffer ? 3 : 0) });
    overlayGroup.add(g);
  }

  for (const p of state.pois) {
    const g = new THREE.Group(); g.position.set(p.wx, 0, p.wz);
    const sp = labelSprite('poi', { category: p.category, staff: !!p.staff }, H.poi, 2);
    const kind = p.staff && p.id.indexOf('fa_') !== 0 && p.id.indexOf('sec_') !== 0 ? 'official' : 'poi';
    sp.userData.target = { kind, id: p.id }; g.add(sp); clickable.push(sp);
    entries.push({ full: sp, priority: p.staff ? 85 : p.category === 'first_aid' ? 40 : 20 });
    overlayGroup.add(g);
  }

  for (const pl of (state.places || [])) {
    const g = new THREE.Group(); g.position.set(pl.wx, 0, pl.wz);
    const sp = labelSprite('place', { tint: pl.tint, badge: pl.badge, brand: pl.brand }, H.place, 2);
    sp.userData.target = { kind: 'official', id: pl.id }; g.add(sp); clickable.push(sp);
    entries.push({ full: sp, priority: pl.brand ? 18 : 10 });
    overlayGroup.add(g);
  }

  for (const e of (state.exits || [])) {
    const g = new THREE.Group(); g.position.set(e.wx, 0, e.wz);
    const sp = labelSprite('exit', { name: e.name }, H.exit, 6); g.add(sp);
    entries.push({ full: sp, pinned: true, priority: 95 });
    overlayGroup.add(g);
  }

  labelEntries = entries.sort((a, b) => b.priority - a.priority);
  declutterDue = 0;
  rebuildRoute(state.route);
}

// The model arrives in chunks (a single 1 MB injectJavaScript call can stall or kill the Android WebView).
const parts = { glb: [], dracoJs: [], dracoWasm: [] };
let expectedChunks = 0, receivedChunks = 0;
window.__map3d = {
  begin(total) { parts.glb = []; parts.dracoJs = []; parts.dracoWasm = []; expectedChunks = total; receivedChunks = 0; },
  chunk(key, text) {
    parts[key].push(text);
    receivedChunks += 1;
    if (receivedChunks % 2 === 0 || receivedChunks === expectedChunks) post({ type: 'progress', value: 0.1 + 0.6 * receivedChunks / Math.max(1, expectedChunks) });
  },
  finish(initialState) {
    const glb = parts.glb.join(''), js = parts.dracoJs.join(''), wasm = parts.dracoWasm.join('');
    parts.glb = []; parts.dracoJs = []; parts.dracoWasm = [];
    post({ type: 'progress', value: 0.75 });
    setTimeout(() => window.__map3d.loadModel(glb, js, wasm, initialState), 0);
  },
  setPaused(value) {
    paused = !!value;
    if (!paused && !rafId) { lastFrame = 0; rafId = requestAnimationFrame(animate); }
  },
  loadModel(glbB64, dracoJsB64, dracoWasmB64, initialState) {
    try {
      const draco = new DRACOLoader();
      const jsUrl = URL.createObjectURL(new Blob([b64ToBytes(dracoJsB64)], { type: 'text/javascript' }));
      const wasmUrl = URL.createObjectURL(new Blob([b64ToBytes(dracoWasmB64)], { type: 'application/wasm' }));
      draco.setDecoderPath({ js: jsUrl, wasm: wasmUrl });
      const loader = new GLTFLoader();
      loader.setDRACOLoader(draco);
      const glbBytes = b64ToBytes(glbB64);
      loader.parse(glbBytes.buffer, '', (gltf) => {
        venueModel = gltf.scene;
        stylePinkNight(venueModel);
        scene.add(venueModel);
        updateOverlays(initialState);
        needsRender = true;
        post({ type: 'ready' });
      }, (err) => post({ type: 'error', message: String(err) }));
    } catch (e) {
      post({ type: 'error', message: String(e) });
    }
  },
  updateOverlays,
  flyTo(wx, wz, h = 220) {
    const [cx, cz] = clampXZ(wx, wz);
    flyTo = {
      startTime: performance.now(), duration: 600,
      fromTarget: controls.target.clone(), toTarget: new THREE.Vector3(cx, 0, cz),
      fromPos: camera.position.clone(), toPos: new THREE.Vector3(cx, h, cz + h * 0.36),
    };
  },
  zoomBy(factor) {
    flyTo = null;
    const off = camera.position.clone().sub(controls.target);
    off.setLength(Math.max(controls.minDistance, Math.min(controls.maxDistance, off.length() * factor)));
    camera.position.copy(controls.target).add(off);
    controls.update();
  },
  resetView() {
    flyTo = {
      startTime: performance.now(), duration: 600,
      fromTarget: controls.target.clone(), toTarget: new THREE.Vector3(...CFG.defaultTarget),
      fromPos: camera.position.clone(),
      toPos: new THREE.Vector3(CFG.defaultTarget[0] + CFG.defaultOffset[0], CFG.defaultTarget[1] + CFG.defaultOffset[1], CFG.defaultTarget[2] + CFG.defaultOffset[2]),
    };
  },
};

controls.addEventListener('start', () => { flyTo = null; });
const raycaster = new THREE.Raycaster();
const down = { x: 0, y: 0 };
renderer.domElement.addEventListener('pointerdown', (e) => { down.x = e.clientX; down.y = e.clientY; });
renderer.domElement.addEventListener('pointerup', (e) => {
  const dx = e.clientX - down.x, dy = e.clientY - down.y;
  if (dx * dx + dy * dy > 64) return;
  const r = renderer.domElement.getBoundingClientRect();
  const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(clickable, false);
  if (hits.length > 0 && hits[0].object.userData && hits[0].object.userData.target) {
    post({ type: 'select', target: hits[0].object.userData.target });
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Render loop: full speed while the camera moves or a route draws, 30 fps when idle (the pulses and the
// "you" marker keep animating), and nothing at all while the map is hidden or the app is in the background.
let paused = false, rafId = 0, needsRender = true, interactingUntil = 0, lastRender = 0;
controls.addEventListener('start', () => { interactingUntil = Infinity; });
controls.addEventListener('end', () => { interactingUntil = performance.now() + 900; });
controls.addEventListener('change', () => { needsRender = true; });
document.addEventListener('visibilitychange', () => window.__map3d.setPaused(document.hidden));
function animate(now) {
  if (paused) { rafId = 0; return; }
  rafId = requestAnimationFrame(animate);
  const active = flyTo || now < interactingUntil || (routeAnim && now - routeAnim.startTime < 800);
  if (!active && !needsRender && now - lastRender < 33) return;
  lastRender = now; needsRender = false;
  const t = now * 0.001;
  if (flyTo) {
    const raw = Math.min(1, (now - flyTo.startTime) / flyTo.duration);
    const ease = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
    controls.target.lerpVectors(flyTo.fromTarget, flyTo.toTarget, ease);
    camera.position.lerpVectors(flyTo.fromPos, flyTo.toPos, ease);
    if (raw >= 1) flyTo = null;
  }
  controls.update();
  const [cx, cz] = clampXZ(controls.target.x, controls.target.z);
  if (cx !== controls.target.x || cz !== controls.target.z) {
    camera.position.x += cx - controls.target.x;
    camera.position.z += cz - controls.target.z;
    controls.target.set(cx, 0, cz);
  }
  for (const s of surgePulses) {
    const c = (t * 1.15) % 1;
    const sc = s.baseScale + c * 1.4;
    s.mesh.scale.set(sc, sc, 1); s.mesh.material.opacity = (1 - c) * 0.85;
  }
  sfYouAnimate(t);
  for (const br of beaconRings) {
    const c = (t * 0.75 + (br.userData.phaseOffset || 0)) % 1;
    const sc = 0.7 + c * 2.1;
    br.scale.set(sc, sc, 1); br.material.opacity = (1 - c) * 0.8;
  }
  const dt = lastFrame ? Math.min(0.1, (now - lastFrame) / 1000) : 0.016;
  lastFrame = now;
  if (declutterDue-- <= 0) {
    declutterDue = 3;
    sfDeclutter(labelEntries, camera, window.innerWidth, window.innerHeight, THREE, camera.position.distanceTo(controls.target) > 430);
  }
  sfFade(labelEntries, dt);
  if (routeAnim) {
    const dp = Math.min(1, (now - routeAnim.startTime) / 700);
    routeAnim.coreGeo.setDrawRange(0, Math.floor((routeAnim.coreGeo.index ? routeAnim.coreGeo.index.count : 0) * dp));
    routeAnim.glowGeo.setDrawRange(0, Math.floor((routeAnim.glowGeo.index ? routeAnim.glowGeo.index.count : 0) * dp));
    const n = routeAnim.orbs.length;
    for (let i = 0; i < n; i++) {
      const u = (t * 0.28 + i / n) % 1;
      routeAnim.orbs[i].visible = u <= dp;
      if (u <= dp) routeAnim.orbs[i].position.copy(routeAnim.curve.getPointAt(u));
    }
    routeAnim.destRing.rotation.z = t * 1.2;
    const ps = 1 + Math.sin(t * 4) * 0.12;
    routeAnim.destRing.scale.set(ps, ps, 1);
  }
  renderer.render(scene, camera);
}
rafId = requestAnimationFrame(animate);
post({ type: 'booted' });
</script>
</body>
</html>`;
}
