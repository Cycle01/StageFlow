import { color, queueColor } from '../../theme/tokens';
import {
  DEFAULT_CAMERA_OFFSET,
  DEFAULT_CAMERA_TARGET,
  VENUE_TARGET_BOUNDS,
} from './coords';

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
<script type="importmap">
{
  "imports": {
    "three": "https://cdn.jsdelivr.net/npm/three@0.172.0/build/three.module.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.172.0/examples/jsm/"
  }
}
</script>
</head>
<body>
<div id="root"></div>
<script type="module">
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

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

function shortLabel(name, maxLen = 14) {
  const c = name.replace(/\\s*\\([^)]*\\)/g, '').replace(/\\s+(West|East|North|South)$/i, '').trim();
  return c.length > maxLen ? c.slice(0, maxLen - 1) + '…' : c;
}

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function shopCardTex(name, mins, tintHex, isSurge, hasOffer) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 112;
  const ctx = c.getContext('2d');
  ctx.save(); ctx.shadowColor = tintHex; ctx.shadowBlur = isSurge ? 22 : 12;
  rrect(ctx, 14, 18, 292, 78, 22); ctx.fillStyle = 'rgba(20,9,20,0.90)'; ctx.fill(); ctx.restore();
  rrect(ctx, 14, 18, 292, 78, 22); ctx.strokeStyle = tintHex; ctx.lineWidth = isSurge ? 4.5 : 3; ctx.stroke();
  rrect(ctx, 26, 30, 82, 54, 16); ctx.fillStyle = tintHex + '2E'; ctx.fill();
  ctx.strokeStyle = tintHex + 'AA'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = tintHex; ctx.font = '700 28px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(mins, 67, 58);
  ctx.fillStyle = '#FFF4FA'; ctx.font = '600 22px system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.fillText(shortLabel(name, 14), 120, 46);
  ctx.fillStyle = isSurge ? '#FF7A72' : '#D3B3C7'; ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText(isSurge ? 'SURGE QUEUE' : hasOffer ? 'FLASH OFFER' : 'TAP FOR MENU', 120, 72);
  if (hasOffer) {
    ctx.save(); ctx.shadowColor = CFG.amber; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(294, 24, 20, 0, Math.PI * 2); ctx.fillStyle = CFG.amber; ctx.fill(); ctx.restore();
    ctx.fillStyle = '#1A0B14'; ctx.font = '800 24px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.fillText('⚡', 294, 25);
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}

function stageBadgeTex(name, highlighted) {
  const c = document.createElement('canvas'); c.width = 360; c.height = 84;
  const ctx = c.getContext('2d');
  ctx.save(); ctx.shadowColor = '#FF69B4'; ctx.shadowBlur = highlighted ? 22 : 12;
  rrect(ctx, 14, 14, 332, 56, 28); ctx.fillStyle = highlighted ? 'rgba(64,18,52,0.94)' : 'rgba(26,11,24,0.88)';
  ctx.fill(); ctx.restore();
  rrect(ctx, 14, 14, 332, 56, 28); ctx.strokeStyle = highlighted ? '#FF9ACB' : '#FFC4E1';
  ctx.lineWidth = highlighted ? 4 : 2.5; ctx.stroke();
  ctx.fillStyle = '#FF9ACB'; ctx.font = '700 26px system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText('♫', 34, 43);
  ctx.fillStyle = '#FFF4FA'; ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText(shortLabel(name, 20).toUpperCase(), 68, 43);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}

function poiBadgeTex(cat) {
  const c = document.createElement('canvas'); c.width = 112; c.height = 112;
  const ctx = c.getContext('2d');
  const tint = (cat === 'first_aid' || cat === 'security') ? CFG.crimson : CFG.cyan;
  ctx.save(); ctx.shadowColor = tint; ctx.shadowBlur = 14;
  ctx.beginPath(); ctx.arc(56, 56, 38, 0, Math.PI * 2); ctx.fillStyle = 'rgba(22,10,22,0.92)'; ctx.fill(); ctx.restore();
  ctx.beginPath(); ctx.arc(56, 56, 38, 0, Math.PI * 2); ctx.strokeStyle = tint; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = tint; ctx.font = '800 32px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const sym = cat === 'first_aid' ? '+' : cat === 'water' ? '💧' : cat === 'toilets' ? 'WC' : cat === 'shuttle_stop' ? 'S' : cat === 'rideshare' ? 'R' : '!';
  ctx.fillText(sym, 56, 58);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}

function hereBadgeTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 72;
  const ctx = c.getContext('2d');
  ctx.save(); ctx.shadowColor = CFG.accent; ctx.shadowBlur = 16;
  rrect(ctx, 16, 12, 224, 48, 24); ctx.fillStyle = CFG.accent; ctx.fill(); ctx.restore();
  ctx.fillStyle = '#2A0A1F'; ctx.font = '800 22px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('● YOU ARE HERE', 128, 37);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}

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

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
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
  const nextKey = route ? route.key : '';
  if (nextKey === currentRouteKey) return;
  currentRouteKey = nextKey;
  clearGroup(routeGroup);
  routeAnim = null;
  if (!route || route.points.length < 2) return;
  const pts = route.points.map(([wx, wz]) => new THREE.Vector3(wx, 4.0, wz));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.25);
  const segs = Math.max(48, pts.length * 24);
  const coreGeo = new THREE.TubeGeometry(curve, segs, 2.2, 8, false);
  coreGeo.setDrawRange(0, 0);
  routeGroup.add(new THREE.Mesh(coreGeo, new THREE.MeshBasicMaterial({ color: 0xffb3da, transparent: true, opacity: 0.96 })));
  const glowGeo = new THREE.TubeGeometry(curve, segs, 5.2, 8, false);
  glowGeo.setDrawRange(0, 0);
  routeGroup.add(new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ color: 0xff4fa3, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false })));
  const orbs = [];
  const oGeo = new THREE.SphereGeometry(3.4, 10, 10);
  const oMat = new THREE.MeshBasicMaterial({ color: 0xfff0f8 });
  for (let i = 0; i < 5; i++) { const o = new THREE.Mesh(oGeo, oMat); o.position.copy(pts[0]); routeGroup.add(o); orbs.push(o); }
  const endPt = pts[pts.length - 1];
  const destRing = new THREE.Mesh(new THREE.RingGeometry(9, 13.5, 32), new THREE.MeshBasicMaterial({ color: 0xff9acb, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
  destRing.rotation.x = -Math.PI / 2; destRing.position.set(endPt.x, 1.8, endPt.z); routeGroup.add(destRing);
  routeAnim = { startTime: performance.now(), coreGeo, glowGeo, curve, orbs, destRing };
  const mid = curve.getPoint(0.5);
  window.__map3d.flyTo(mid.x, mid.z, Math.max(220, Math.min(460, pts[0].distanceTo(endPt) * 1.45)));
}

function updateOverlays(state) {
  clearGroup(overlayGroup);
  clickable = []; surgePulses = []; floats = []; beaconRings = [];

  for (const z of state.zones) {
    const g = new THREE.Group(); g.position.set(z.wx, 0, z.wz);
    const hl = z.isStage && state.highlightStages;
    const r = z.isStage ? 20 : 12;
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 2.2, r, 32), new THREE.MeshBasicMaterial({ color: (z.isCurrent || hl) ? 0xff9acb : 0xc97fb2, side: THREE.DoubleSide, transparent: true, opacity: (z.isCurrent || z.isStage) ? 0.85 : 0.45 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 1.1; g.add(ring);
    const hit = new THREE.Mesh(new THREE.SphereGeometry(z.isStage ? 24 : 16, 10, 10), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = z.isStage ? 18 : 10; hit.userData = { target: { kind: 'zone', id: z.id } }; g.add(hit); clickable.push(hit);
    if (z.isStage) {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 28, 6), new THREE.MeshBasicMaterial({ color: 0xff9acb, transparent: true, opacity: 0.65 }));
      stem.position.y = 14; g.add(stem);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: stageBadgeTex(z.name, hl), transparent: true, depthTest: false }));
      sp.position.y = 32; sp.scale.set(62, 14.5, 1); sp.userData = { target: { kind: 'zone', id: z.id } }; g.add(sp); clickable.push(sp);
      floats.push({ obj: sp, baseY: 32, phase: z.wx * 0.03 });
    }
    if (z.isCurrent) {
      for (let i = 0; i < 2; i++) {
        const pr = new THREE.Mesh(new THREE.RingGeometry(10, 13.5, 32), new THREE.MeshBasicMaterial({ color: 0xff9acb, side: THREE.DoubleSide, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
        pr.rotation.x = -Math.PI / 2; pr.position.y = 1.5; pr.userData = { phaseOffset: i * 0.5 }; g.add(pr); beaconRings.push(pr);
      }
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 7.5, 42, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xff9acb, transparent: true, opacity: 0.24, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      beam.position.y = 21; g.add(beam);
      const hs = new THREE.Sprite(new THREE.SpriteMaterial({ map: hereBadgeTex(), transparent: true, depthTest: false }));
      hs.position.y = 44; hs.scale.set(44, 12.5, 1); hs.userData = { target: { kind: 'zone', id: z.id } }; g.add(hs); clickable.push(hs);
      floats.push({ obj: hs, baseY: 44, phase: 0 });
    }
    overlayGroup.add(g);
  }

  for (const v of state.vendors) {
    const g = new THREE.Group(); g.position.set(v.wx, 0, v.wz);
    const tintHex = CFG.queueColor[v.level] || CFG.queueColor.unknown;
    const tintNum = new THREE.Color(tintHex).getHex();
    const isSurge = v.level === 'surge';
    const op = v.isOpen ? 1 : 0.4;
    const ring = new THREE.Mesh(new THREE.RingGeometry(7.2, isSurge ? 11.2 : 9.8, 28), new THREE.MeshBasicMaterial({ color: tintNum, side: THREE.DoubleSide, transparent: true, opacity: 0.9 * op }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 1.3; g.add(ring);
    if (isSurge && v.isOpen) {
      const pr = new THREE.Mesh(new THREE.RingGeometry(10, 13.5, 28), new THREE.MeshBasicMaterial({ color: tintNum, side: THREE.DoubleSide, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
      pr.rotation.x = -Math.PI / 2; pr.position.y = 1.45; g.add(pr); surgePulses.push({ mesh: pr, baseScale: 1 });
    }
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.85, 20, 6), new THREE.MeshBasicMaterial({ color: tintNum, transparent: true, opacity: 0.65 * op }));
    stem.position.y = 10; g.add(stem);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: shopCardTex(v.name, v.minutesLabel, tintHex, isSurge, v.hasOffer), transparent: true, opacity: op, depthTest: false }));
    sp.position.y = 24; sp.scale.set(48, 16.8, 1); g.add(sp); floats.push({ obj: sp, baseY: 24, phase: (v.wx + v.wz) * 0.04 });
    if (v.isOpen) {
      const target = { kind: 'vendor', id: v.id };
      sp.userData = { target }; clickable.push(sp);
      const hit = new THREE.Mesh(new THREE.SphereGeometry(16, 8, 8), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.y = 14; hit.userData = { target }; g.add(hit); clickable.push(hit);
    }
    overlayGroup.add(g);
  }

  for (const p of state.pois) {
    const g = new THREE.Group(); g.position.set(p.wx, 0, p.wz);
    const tintNum = new THREE.Color((p.category === 'first_aid' || p.category === 'security') ? CFG.crimson : CFG.cyan).getHex();
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.5, 6.8, 20), new THREE.MeshBasicMaterial({ color: tintNum, side: THREE.DoubleSide, transparent: true, opacity: 0.78 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 1.2; g.add(ring);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 14, 6), new THREE.MeshBasicMaterial({ color: tintNum, transparent: true, opacity: 0.55 }));
    stem.position.y = 7; g.add(stem);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: poiBadgeTex(p.category), transparent: true, depthTest: false }));
    sp.position.y = 16; sp.scale.set(17, 17, 1); sp.userData = { target: { kind: 'poi', id: p.id } }; g.add(sp); clickable.push(sp);
    floats.push({ obj: sp, baseY: 16, phase: p.wz * 0.05 });
    overlayGroup.add(g);
  }

  rebuildRoute(state.route);
}

window.__map3d = {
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

function animate(now) {
  requestAnimationFrame(animate);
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
  for (const br of beaconRings) {
    const c = (t * 0.75 + (br.userData.phaseOffset || 0)) % 1;
    const sc = 0.7 + c * 2.1;
    br.scale.set(sc, sc, 1); br.material.opacity = (1 - c) * 0.8;
  }
  for (const f of floats) f.obj.position.y = f.baseY + Math.sin(t * 2.0 + f.phase) * 1.1;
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
requestAnimationFrame(animate);
post({ type: 'booted' });
</script>
</body>
</html>`;
}
