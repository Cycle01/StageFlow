# Brief v3: model the real NIBIRU venue in Blender (accurate base already built)

Use the blender MCP tools (Blender 4.5, server on localhost:9876). The open file is C:\Users\Lus\Desktop\backend bogdan\map3d\beach_map.blend.

## UPDATE: phone size limits (these override anything below)

- The map was trimmed to the festival area only: X -400..440, Y -380..460 (metres). Build NOTHING outside that box. Skip the far town: no roofs or trees outside the box, at most 40 trees outside the venue outline in total.
- Phone budget: under 120,000 rendered triangles including instances, under 50,000 unique triangles, at most 30 materials. Fewer, bigger, cleaner shapes beat many small ones. Part 1 (World) is now small: camping tents, a few parked cars, beach parasols in the south-east corner only.
- Final beach_map.glb must be under 3 MB, beach_map_lite.glb under 1 MB.

## UPDATE 2: style target is the official 2D map

- Match C:\Users\Lus\Desktop\backend bogdan\map3d\reference\official_2d_full.webp (full resolution 3840 x 2016): bright green fields, cream paths, light green lawns, pink and magenta stalls with light pink roofs, cartoon planets, round mid-green trees, pale blue sea. Ignore the dark violet look of ref_3d_view.jpg.
- The shared M_* materials were already recoloured to that palette: keep using them, do not change their colours or add dark materials.

## What is already in the scene (DO NOT move, delete or edit it)

- Collection **C_Base**: the exact real geometry of the venue, imported from OpenStreetMap: venue ground, lawns, curved footpaths, roads, railway, platform, parking, camping area, beach, sea, foam line, barriers, and plain town buildings. This is the ground truth: everything you build sits on it.
- Collection **C_Markers**: exact positions, one cube per item.
  - `stand_<name>` cubes: the real positions of 65 stands (food, coffee, bars, shops), with custom properties category, lat, lng.
  - `point_<id>` cubes: places read off the official map (entrances, stages, experiences, toilets, medical, VIP, carousel tent).
  Read positions with `bpy.data.objects[name].location` (X, Y in metres, Z up). Never invent a position for something that has a marker.
- Empty collections for you: **C_World**, **C_Venue**, **C_Detail**, **C_Pins**.
- 28 shared materials named M_* (M_Lawn, M_Path, M_Asphalt, M_Sand, M_SeaShallow, M_TreeA, M_TreeB, M_Trunk, M_StallPink, M_StallMagenta, M_StallYellow, M_StallPurple, M_White, M_Metal, M_LED, M_LEDLime, M_Water, M_Red, M_Teal, M_Building, M_Roof, ...). Reuse them; add new ones only if really needed (max 40 total), prefixed M_.

## Style target: look at these first

C:\Users\Lus\Desktop\backend bogdan\map3d\reference\: ref_3d_view.jpg (the 3D look to match), official_full.jpg and the tile_*.jpg images (the official illustrated map: what each place looks like and how dense it is), legend_1.jpg / legend_2.jpg (what the letters and numbers mean). Also C:\Users\Lus\Desktop\backend bogdan\map3d\preview.png shows the current base.
Match the reference's density and readability: colourful pink, magenta, yellow and purple stalls packed along the paths, hundreds of round trees ringing the lawns, recognisable stage structures with LED screens, giant planet sculptures, rides. Do not add the NIBIRU logo or any text.

## Work split: Orchestrator, run Parts 1, 2 and 3 as parallel Gemini sub-agents

Rules for every sub-agent: work ONLY inside your own collection; never use bpy.ops.object.select_all or delete anything outside your collection; never touch C_Base or C_Markers; build with execute_blender_code in short scripts; after each step call get_viewport_screenshot and compare with the reference; every repeated prop is a linked duplicate (same mesh data) so it exports as GPU instances. Low poly: tree under 80 triangles, car under 120, person under 50, stall under 150, tent under 60.

**Part 1, sub-agent "World" (collection C_World):**
- Simple roofs (M_Roof) on the C_Base town buildings inside the box only.
- Trees: at most 40 round trees outside the venue outline.
- Camping: inside the camping_ground area, 6 to 8 rows of small tents (mixed pink, white, purple) and a few gazebos, like tile_north_west.jpg.
- Parking: at most 30 cars on the parking object inside the box.
- Beach: parasols and sun loungers in rows on the beach near the venue, two beach bars.
- Railway: rails and sleepers on the railway ribbon, a small station building at the platform.

**Part 2, sub-agent "Venue" (collection C_Venue): the landmarks, each at its marker:**
- point_* markers and stand markers named after venues: Nibiru Arena (stand_nibiru_arena: big main stage with truss roof, huge LED screen M_LED, side screens, speaker hangs, crowd barriers, palm plaza in front like tile_south_west.jpg), Nibiru Central Stage (stand_nibiru_central_stage: big pink truss stage facing the park, like tile_north_east.jpg), Nibiru Space Theater (stand_nibiru_space_theater: round amphitheatre with stepped seating, like the I/V area in tile_mid_east.jpg), point_beraria_c (beer hall / big tented terrace), point_fool_standup_d (pink half-dome stage), point_hype_play_e (domes, checkerboard play structures, slides, like tile_south_east.jpg), point_fun_park_f (fairground rides: carousel, swing ride), point_ferris_wheel_h (ferris wheel about 25 m), point_zipline_j (zipline tower and cable), point_padel_p and stand_basketball_court (blue padel courts, basketball courts with markings), point_roller_rink_q (oval rink), point_music_s / point_music_t / point_music_v (small music stages), stand_muzeul_planetelor (6 to 8 giant planet sculptures of different sizes, some with rings, banded colours, spread over the west lawn around the marker, like tile_mid_west.jpg), point_carousel_tent (big striped pink circus tent with guy lines), point_vip_zone (VIP deck), point_hospital_nw and stand_medical (white medical tents with red cross), stand_lidl (supermarket pavilion), stand_lidl_tower_1 / stand_lidl_tower_2 (tall branded towers, no text), point_entrance_nw / point_entrance_se (entrance arches with scan lanes).

**Part 3, sub-agent "Detail" (collection C_Detail):**
- Replace every remaining stand_* marker with a modelled stall at the same location, facing the nearest footpath: food = pink/yellow food trucks or kiosks, coffee = yellow kiosk, nightlife = magenta bar with counter, shopping/beauty = purple or white boutique cubes. Name each stall `stall_<same name as the marker>`.
- Then about 80 extra decorative stalls (deco_stall_###) packed along the footpaths where the official map shows stall rows (north edge row, the curved rows around the east loop, the fashion street), never on a path centre line.
- About 200 round trees ringing the lawns and path edges, bushes, benches, bins, lamp posts, string lights over the food rows, and small crowds of people in front of the stages.
- point_wc_* markers: rows of 6 portable toilet cabins.

**Part 4, Orchestrator, after Parts 1 to 3:**
- Hide the C_Markers collection from render and export (keep it in the file).
- C_Pins: floating teardrop pins 3 m tall, 8 m above ground, over toilets (teal), entrances (yellow), medical (red), named pin_<marker name>.
- Phone budget: under 300,000 rendered triangles including instances, under 120,000 unique triangles. Print the counts.
- Save the .blend, then export C:\Users\Lus\Desktop\backend bogdan\map3d\beach_map.glb: export_format='GLB', use_visible=True, export_apply=True, export_yup=True, export_gpu_instances=True, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_cameras=False, export_lights=False. Then a lite version beach_map_lite.glb without people, with half the trees, cars and decorative stalls.
- Render: run the script C:\Users\Lus\Desktop\backend bogdan\map3d\blender\render_preview.py inside Blender (it writes preview.png and preview_top.png).
- Print the final report: triangle counts, material count, object count, both GLB sizes.
