# StageFlow 3D Map (`mobile/components/map3d`)

Optional Three.js 3D view for the Map tab (`mobile/app/(tabs)/map.tsx`). The 2D SVG map (`FestivalMap`) remains the default (`2D`) and automatic fallback.

## Renderer choice (Web vs Expo Go)

- **Web (`FestivalMap3D.web.tsx` + `sceneEngine.ts`)**: Plain `three` (`WebGLRenderer`, `GLTFLoader`, `DRACOLoader`, `OrbitControls`) rendering `map3d/beach_map.glb` (bundled offline in `assets/beachMapFull.ts`). The parsed `THREE.Group` and `DRACOLoader` are cached in module-level singletons so toggling `2D ↔ 3D` never reloads the GLB.
- **Native / Store Expo Go (`FestivalMap3D.native.tsx` + `webviewHtml.ts`)**: `react-native-webview` running Three.js with `map3d/beach_map_lite.glb` (bundled offline in `assets/beachMapLite.ts`).
  - **Why WebView instead of `expo-gl`?** Both `beach_map.glb` and `beach_map_lite.glb` require `KHR_draco_mesh_compression`. Three.js's `DRACOLoader` requires `WebAssembly` and Web Workers, which are not available in Expo Go's Hermes JS runtime. `react-native-webview` is built into store Expo Go (zero custom native modules) and provides hardware-accelerated WebGL2, WASM Draco decoding, and 60 fps native touch orbit/pinch without crossing the RN bridge on every frame.

## Coordinate conversion

Defined once in `coords.ts` (`gridToWorld`):

```ts
// Grid (0..1000) -> GLB world (metres, Y-up)
// Example: Nibiru Arena (517, 669) -> (34.28, h, 101.96)
gridToWorld(x, y, h = 0) => [0.84 * x - 400, h, 0.84 * y - 460]
```

## Camera, Overlays & Live Updates

- **Camera**: Starts in a high top-down perspective (`DEFAULT_CAMERA_OFFSET = [0, 520, 175]`) with pinch zoom, drag rotate/tilt, and clamped orbit target (`x ∈ [-260, 280]`, `z ∈ [-260, 260]`) so the venue never leaves the viewport. Selecting a pin, centering on location, or starting a route triggers a 600 ms cubic ease-in-out fly-to animation (cancelled immediately if the user drags).
- **Overlays (drawn from `pack` + `live`, never baked into the GLB)**:
  - **Vendors**: Queue-coloured ground rings (`short` mint, `moderate` amber, `surge` crimson with expanding radar pulse), vertical holographic light tether, floating glassmorphic UI card with minutes + short name, and floating ⚡ amber offer badge.
  - **Zones / Stages**: Stage halos and floating marquee pills (`♫ STAGE NAME`); current zone gets expanding pink sonar rings, a vertical neon beacon beam, and a `YOU ARE HERE` badge.
  - **POIs**: Colour-coded ground ring, tether, and icon badge (`+`, `💧`, `WC`, `S`, `R`, `!`).
  - **Routes**: Glowing pink `TubeGeometry` (`#FFB3DA` core + additive `#FF4FA3` outer aura) along `path_zone_ids` with a 700 ms draw-on animation, flowing directional orbs, and a rotating destination reticle.
- **Live updates**: Queue, offer, filter, and route changes call `updateOverlays` without reloading the GLB.
- **Fallback**: If the 3D scene fails to load or exceeds 4 seconds (`LOAD_TIMEOUT_MS = 4000`), `onFallback` displays a toast and switches back to 2D.
- **Styling**: Midnight plum background (`#100810`), pink rim light (`#FF4FA3`), stage point lights, darkened sea (`M_SeaShallow` → `#0D2230`), and glowing pink/magenta stalls matching `mobile/theme/tokens.ts`.

## Verification

- `npm --prefix mobile run typecheck` (`tsc --noEmit`): passes cleanly.
- `npm --prefix mobile test`: all 7 unit tests pass.
- **Web browser**: verified live on `http://localhost:8082/map` (loaded in ~355 ms, 0 console/network errors, 2D/3D switch, floating shop UI cards, and glowing pink walking route confirmed with screenshots).
- **Expo Go (physical device / simulator)**: not tested directly on a physical phone in this environment (WebView path verified via TypeScript + shared scene logic).
