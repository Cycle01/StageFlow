# StageFlow mobile — optimization plan

Goal: a faster, lighter, smoother app **without changing how it looks or what it does**.
Everything below was measured in the repo on 12 Dec 2026. Nothing has been changed yet.

**How to read this:**
- **Impact** is the size, speed or battery you'd notice.
- **Effort** is the work to do it.
- **Risk** is the chance of breaking a look or feature.

---

## Top 5 (do these first)

| # | What | Impact | Effort | Risk |
|---|------|--------|--------|------|
| 1 | Stop embedding the 3D map and three.js as text inside the JavaScript bundle | **High** (≈2.7 MB of JS, slower start) | Medium | Low |
| 2 | Compress the photos (PNG → WebP, resize to screen size) | **High** (≈2 MB less app size) | Low | None |
| 3 | Stop re-drawing every map pin every 5 seconds | **High** (smoother map, less battery) | Low | Low |
| 4 | Use a virtualized list for Food Court, Line-up and News | Medium (smoother scrolling) | Low | Low |
| 5 | Lighter glows and fewer entry animations on Android | Medium (smoother scrolling, less GPU) | Low | Low: keep the same look |

---

## 1. App size and start-up time

### 1.1 3D map data embedded as text (biggest win)
`mobile/components/map3d/assets/` holds four huge string files that go straight into the JS bundle:

| File | Size | Used by |
|------|------|---------|
| `beachMapFull.ts` | 880 KB | web 3D map |
| `threeBundle.ts` | 837 KB | phone 3D map (WebView) |
| `beachMapLite.ts` | 714 KB | phone 3D map |
| `dracoDecoder.ts` | 335 KB | both |

About **2.7 MB** of text is parsed by the JS engine at start-up, even if the user never opens the 3D map. Base64 is also about 33% bigger than the real file.

**Fix (same map, same look):**
- Ship them as real files (`.glb`, `.js`, `.wasm`) in `assets/` and load them with `expo-asset` only when the 3D tab opens.
- Point the WebView at the local file URI instead of inlining the code.
- Lazy-load the 3D screen with `React.lazy` or a dynamic `import()`, so the start-up bundle doesn't contain it at all.
- The web build never needs the "lite" map, and the phone build never needs the "full" one. Make sure each platform file imports only its own.

**Expected:** about 2.7 MB less JavaScript to parse, a faster cold start (often 0.5–1.5 s on mid-range Android), and lower memory use.

### 1.2 Photos are much bigger than the screen needs
The `assets/` folder is **3.5 MB** in total. The biggest files:

| File | Size | Note |
|------|------|------|
| `map/nibiru_official_2026.jpg` | 610 KB | map base image; keep it sharp, but try WebP at quality 85 |
| `places/central-stage.png` | 495 KB | **PNG photo**: WebP would be ≈80–120 KB |
| `places/festival-city-night.png` | 457 KB | **PNG photo**: WebP ≈90 KB |
| `places/nibiru-arena.webp` | 382 KB | resize to 1080 px wide |
| `places/camping.png` | 333 KB | **PNG photo**: WebP ≈60 KB |
| `news/*.webp` (3 files) | 750 KB | resize to 1080 px wide |
| `litoral-stage.jpg`, `litoral-blue-hour.jpg` | 276 KB | check they're still used (`litoral-blue-hour` is used by `Atmosphere.tsx`) |

**Fix:** convert the PNG photos to WebP and cap every photo at 1080 px wide (phones never show them wider). Keep the logo as PNG, because it needs a transparent background.
**Expected:** about 2 MB less, with no visible difference.

### 1.3 Unused or misplaced dependencies
- **`@types/node`** is in `dependencies`; move it to `devDependencies`. It doesn't change the app size, but it's cleaner.
- **`expo-audio` + `expo-file-system`** are only used by the Gemini voice fallback (`VoiceRecorder.tsx`). If the release APK always uses on-device speech-to-text, the recorder can be removed from the release build. That saves native code (roughly 1–2 MB) and the microphone-recording permission flow. Keep it if you still want voice in Expo Go.
- **`expo-blur`**, used in `Atmosphere.tsx`, is GPU-heavy on Android. See 3.2.

### 1.4 Fonts
Five font files load before the first screen (Inter 400/500/600/700 + Anton).
- Check whether **Inter 500** is used much. If not, map it to 400 or 600 and drop one file.
- Keep the splash screen up only until fonts are ready (already the case). Don't block on anything else.

### 1.5 Android build settings
- Ship an **AAB** to Google Play, not one big APK. Play then sends each phone only its own CPU type, so the download is much smaller. For direct APK sharing, build per-ABI (`arm64-v8a` is all an S22 needs).
- Turn on R8 / ProGuard minify and resource shrinking for release (`android.enableProguardInReleaseBuilds=true`, `android.enableShrinkResourcesInReleaseBuilds=true` in `gradle.properties` or the `expo-build-properties` plugin).
- Keep Hermes on (the default). It precompiles the JS for a faster start.

---

## 2. Smoothness (re-renders)

### 2.1 Every live update re-draws the whole map
`useMapModel.ts` recomputes `selectMap(pack, live, …)` whenever `live` changes, and live data is polled **every 5 seconds** (`services/sync.ts`). On each poll the whole SVG map re-renders: about 200 official pins, zone labels, routes and markers. Pins are not memoized.

**Fix (same look):**
- Wrap `OfficialPin`, `ZoneLabel` and the vendor pin components in `React.memo`, with stable props (ids and numbers, not new objects).
- Split the map data into a **static layer** (official places, zones: computed once per pack) and a **live layer** (queues, staff, emergency: changes every poll). Only the live layer should re-render.
- `useMemo` on the filtered pin lists, keyed by filter and zoom level, not by `live`.

**Expected:** panning and zooming stay smooth while data refreshes, with less battery and heat.

### 2.2 Whole-store subscriptions
**23** places call a store without a selector: `useSession()`, `useLive()`, `useMapUi()`, `useClock()`, … Each of those components re-renders when *anything* in that store changes. That includes the 15-second clock tick and every 5-second live poll.

**Fix:** select only the fields a component needs, e.g. `useSession((s) => s.zoneId)`, or `useShallow` from `zustand/react/shallow` when you need several. This changes no behaviour.

### 2.3 Map gestures run on the JS thread
The 2D map's pan, pinch and double-tap gestures use `.runOnJS(true)` (`FestivalMap.tsx`). The movement itself is already on shared values, which is good, but the gesture callbacks still go through the JS thread. When JS is busy, for example while parsing a poll, the map can stutter.

**Fix:** write the `onUpdate` handlers as worklets, without `runOnJS`, and call `runOnJS(setView)` only in `onFinalize`. The feel stays the same, minus the hitches.

### 2.4 Long lists render every item at once
Food Court (72 brands), Line-up and News map every item inside a `ScrollView`. Every card mounts at once: badges, gradients, glows and an entry animation each.

**Fix:** use `FlatList` (built in), or `@shopify/flash-list` for even better scrolling, with `initialNumToRender≈8`. The cards look identical; only the visible ones are drawn.

### 2.5 Polling
- Pause polling while the app is in the background. It already checks `AppState`, but the interval keeps firing; clear it and restart it on `active`.
- Poll every 10–15 s when not on the Live or Map tab. Keep 5 s only where queues are on screen.
- **Backend:** add an `ETag` to `/live-state` and answer `304 Not Modified` when nothing changed. The phone then skips parsing and re-rendering entirely. Today every poll downloads 4.4 KB and re-renders even when the data hasn't changed.

---

## 3. Graphics and animation (same look, less work)

### 3.1 Glows
**53** places use `boxShadow` glows. On Android, each blurred shadow is drawn off-screen and is expensive inside scrolling lists.
- Keep the glow on **buttons and selected chips** (that's the look).
- On list cards, swap the blurred shadow for a soft border plus a faint gradient. It looks almost the same, and it's far cheaper.
- Never animate a `boxShadow`. Animate opacity or scale instead (already mostly the case).

### 3.2 Blur
`Atmosphere.tsx` uses `expo-blur`. Real-time blur is one of the heaviest things a phone can draw. Swapping it for a pre-blurred image, or a gradient, looks the same on a static background.

### 3.3 Entry animations
**10** screens wrap content in `Reveal` (fade + slide in). With long lists, dozens of animations start at once.
- Animate only the first 6–8 items. The rest appear instantly; nobody sees them animate anyway.
- Skip the animation when coming back to a tab that was already open.

### 3.4 3D map
- **Cap the pixel ratio** at 2 (`renderer.setPixelRatio(Math.min(devicePixelRatio, 2))`). The S22 is 3× and draws 2.25× more pixels for no visible gain.
- **Render on demand:** draw a frame only while the camera moves or the You marker animates, instead of 60 fps forever. This is the biggest battery saving in the app.
- **Labels:** cache the label canvas textures by text and kind, so a re-filter doesn't redraw every label.
- **Pause** the render loop when the 3D tab isn't visible, or the app is in the background.

---

## 4. Data

- `data/food_directory.generated.json` (28 KB) and `data/nibiru_places.generated.json` (22 KB) are parsed at start. That's fine, but build the lookup maps (`brandById`, `findStand`) **once** as `Map`s, not with `Array.find` on every call.
- `findOfficial`, `brandForPlace` and `crowdEstimate` run inside render for every pin. Memoize the results per id.
- The 33 KB bootstrap pack is cached locally already. Good.

---

## 5. Suggested order of work

1. **Photos to WebP and resized** (1 hour, zero risk): about 2 MB less right away.
2. **Store selectors + `React.memo` on map pins** (half a day): smooth map during live updates.
3. **`FlatList` for Food, Line-up and News** (half a day): smooth scrolling.
4. **Lighter glows on list cards, animate only the first items** (2–3 hours): smoother on mid-range Android.
5. **3D: pixel ratio cap + render on demand + pause when hidden** (half a day): big battery win.
6. **3D assets as files, lazy-loaded** (1 day): about 2.7 MB less JS and a faster cold start.
7. **ETag / 304 on `/live-state`** (2 hours, backend): less data and fewer re-renders.
8. **Release build: AAB + R8 + resource shrinking** (1 hour): smaller download.

After each step, check on the S22:
- cold start time;
- scrolling Food Court;
- panning the 2D map while data refreshes;
- 3D map battery over 5 minutes.

Compare with today's build to confirm each step helped.

---

## What not to change
- The **colours, fonts, glow on buttons, planet/logo, photos and animations on first view**. They are the look.
- **Real data behaviour:** queues, emergency routing, menus and the AI. Every change above keeps the same output.
