# Brief v2 — StageFlow 3D festival map in the style of the NIBIRU map

Blender 4.5 is open with the BlenderMCP server on localhost:9876 (blender MCP tools). A previous attempt left a dark, generic town in the scene: it is WRONG, delete every object, collection, material and mesh in the file first (Part 0).

## Look at the reference first (mandatory)

Open and study these images before building anything. They are the quality and style target:

- C:\Users\Lus\Desktop\backend bogdan\map3d\reference\ref_3d_view.jpg (the 3D view: the look to match)
- C:\Users\Lus\Desktop\backend bogdan\map3d\reference\ref_2d_full.jpg (the illustrated 2D map: density and features)
- C:\Users\Lus\Desktop\backend bogdan\map3d\reference\ref_2d_north.png, ref_2d_south.png, ref_2d_west.png (close-ups)

Live page for more angles: https://nibiru.net/en/map (switch 3D / 2D, zoom in).

Match their style, density and kinds of features. Do NOT copy their logo, the word NIBIRU, "Harta Oficiala", or any text or branding: this is the StageFlow demo festival, and the stage and zone positions come from the StageFlow grid below, not from the reference.

What makes the reference look right (reproduce all of it):
- Bright, readable from above: green lawns, sandy curved paths, turquoise sea, pale sand beach; dark asphalt only for roads and parking; the area outside the venue is a deep violet ground.
- Very dense: hundreds of small colourful stalls (pink, magenta, yellow, purple, white roofs) packed along curved paths, and hundreds of round trees ringing every lawn.
- Landmarks: giant planet sculptures (spheres of different sizes with rings, banded colours) on a lawn, a striped carousel or circus tent, big stage structures with LED screens and truss, a big LED-wall stage near the beach.
- Context outside the fence: a campsite with rows of tents, big parking lots with painted bays and many cars, a bus station, a helipad, a railway line with a station building, a main road, and town streets with houses.
- Big floating map pins above key points (WC teal, entrance yellow, first aid red).

## Grid (source of truth for positions)

App grid 0..1000, origin top-left, y downward, sea to the east. Blender X = x/10, Y = -y/10, Z up, 1 unit = 1 m. Festival site 100 x 100 m; the world extends X -70..160, Y 50..-170.

Zones (name the root object zone_<id>, parent its parts to it):
main_stage (720,220) · trap_stage (250,240) · electronic_tent (760,660) · food_west (300,520) · food_east (620,460) · hydration_central (480,380) · first_aid_north (480,140) · main_entrance (180,840) · shuttle_hub (330,930) · gate_b (640,900)

Walkways (zone pairs, draw as sandy paths 3 m wide that CURVE gently, like the reference, never ruler-straight): main_entrance-shuttle_hub, food_west-main_entrance, gate_b-main_entrance, gate_b-shuttle_hub, electronic_tent-gate_b, food_west-trap_stage, food_west-hydration_central, hydration_central-trap_stage, first_aid_north-trap_stage, first_aid_north-hydration_central, food_east-hydration_central, hydration_central-main_stage, first_aid_north-main_stage, food_east-main_stage, electronic_tent-food_east, electronic_tent-main_stage.

Vendors (tappable, name vendor_<id>): street_burger_west (262,498), wrap_roll_west (300,562), covrig_co_west (340,498), bar_litoral_west (344,552), veggie_lab_east (584,436), langos_mare_east (622,502), mici_grill_east (660,436), pizza_felie_east (664,490), bar_val_east (580,490), gelato_tent (800,704), espresso_poarta (216,806), bar_trap (212,286).

Points (tappable, name poi_<id>): water_central (480,380), water_main (760,270), water_trap (290,206), toilets_west (236,566), toilets_east (700,530), toilets_north (420,150), toilets_gate (140,790), fa_north_tent (480,140), fa_south_post (716,716), sec_main_gate (206,866), sec_main_stage (676,196), stop_shuttles (330,930), stop_local_bus (284,956), rideshare_gate_b (640,900).

Fence: (7,-7)->(85,-7)->(85,-80)->(7,-80)->(7,-7), gaps on the bottom edge at X 15..21 and X 61..67. Beach X 85..90, sea X 90..160.

## Palette (shared materials, Principled BSDF, roughness 0.8, no image textures; create them all in Part 0 and reuse by name)

M_Lawn #4FA83D · M_LawnDark #2F7A2B · M_Path #E3D3A6 · M_Plaza #CFC6B0 · M_Asphalt #3A3A46 · M_Marking #F2F2F2 · M_Outside #3B2A78 (violet ground outside the venue) · M_Sand #F0E2B6 · M_SeaShallow #5FD3E0 · M_SeaDeep #2BA6C4 · M_Foam #FFFFFF · M_TreeA #2E8B3A · M_TreeB #3FA34D · M_Trunk #6B4A2B · M_StallPink #FF4FA3 · M_StallMagenta #C2187A · M_StallYellow #FFC93C · M_StallPurple #7B3FBF · M_White #F4F4F6 · M_Metal #8C8C99 · M_LED emissive #FF4FD8 strength 3 · M_LEDLime emissive #CCFF00 strength 3 · M_Water #29B6F6 · M_Red #E53935 · M_Teal #26C6DA.
Planet materials may add 4 more (orange/brown banded, pink, blue-green, cream).

## Work split — run Parts 1, 2 and 3 in PARALLEL as separate sub-agents after Part 0

Rules for every sub-agent: work only inside your own collection; never call bpy.ops.object.select_all, never delete or modify objects outside your collection, never change the scene's materials except by reusing the M_ ones; build with execute_blender_code in short scripts; after each step call get_viewport_screenshot and compare with the reference images; use linked duplicates (same mesh data) for every repeated prop.

**Part 0 (orchestrator, before the others):** wipe the file, create collections C_World, C_Venue, C_Detail, C_Pins, create all M_ materials, set the world background to dark violet, add a sun light (for previews only).

**Part 1 — sub-agent "World" (collection C_World):** terrain and context. Violet outside ground; sea (low-poly facets, shallow near shore to deep), foam line, sand beach with parasols and sun-lounger rows (instances) and two beach bars; north of the fence (Y 0..40) a campsite with 8 rows of small tents (instances, mixed colours) and a camping gate; west of the fence: a railway (2 rails on sleepers along X -20) with a small station building at the south end, a main road along X -35 with markings, two big parking lots with painted bays and about 150 cars (4 car models, 6 colours, instances), a bus station canopy with 4 buses, a helipad (circle with H marking); south of the fence: two town streets with 25 to 40 small houses and blocks (white walls, red or grey roofs) and street trees.

**Part 2 — sub-agent "Venue" (collection C_Venue):** the festival grounds. Green lawns filling the site, darker lawn borders, curved sandy walkways from the list, paved plazas at food_west, food_east, hydration_central and main_entrance; the fence with posts; all zone_ roots with recognisable structures: main_stage = big stage with truss arch, LED screen (M_LED), side screens and speaker hangs, crowd barriers; trap_stage = second stage with roof and LED screen; electronic_tent = large striped circus/dome tent with an LED ring; first_aid_north = white tent with red cross; hydration_central = water tower plus taps; main_entrance and gate_b = entrance arches with scan lanes; shuttle_hub = bus bays. Add the landmarks: 6 giant planet sculptures of different sizes (2 with rings) on the lawn between trap_stage and food_west (around X 10..22, Y -30..-48), a striped carousel tent near the south-west, and a big LED-wall stage façade near the beach east of main_stage (decorative, name deco_ledwall).

**Part 3 — sub-agent "Detail" (collection C_Detail):** density. The 12 vendor_ stalls at their exact positions (food trucks or kiosks 3 x 2.5 x 3, coloured awnings, food = pink/yellow, drinks = magenta/purple). Then about 150 extra decorative stalls (deco_stall_###, 4 to 5 stall models as instances, mixed pink, magenta, yellow, purple, white roofs) packed in clusters along the walkways and around the plazas, like the reference; never on top of a walkway centre line or a zone structure. The 14 poi_ objects (toilet cabin rows, water stations, red-cross posts, security booths, bus shelters, rideshare sign). About 400 round trees (3 tree models, instances) ringing the lawns and paths, plus bushes; benches, bins and lamp posts along paths; small crowds (low-poly people instances) in front of the stages.

**Part 4 (orchestrator, after Parts 1 to 3 finish):** in C_Pins add big floating pins (teardrop pin, 3 m tall, 6 m above ground) over each toilets_*, main_entrance, gate_b, fa_* point, coloured teal, yellow and red, named pin_<poi or zone id>. Then check, fix overlaps between collections, and export.

## Phone budget (hard rules)

- Base models stay low-poly: tree under 80 triangles, car under 120, person under 50, stall under 150, tent under 60.
- Repeated props are linked duplicates and are exported with export_gpu_instances=True.
- Under 300,000 rendered triangles including instances, under 120,000 unique triangles, at most 32 materials, no image textures, all modifiers applied.

## Export (Part 4)

1. Save to C:\Users\Lus\Desktop\backend bogdan\map3d\beach_map.blend
2. Export C:\Users\Lus\Desktop\backend bogdan\map3d\beach_map.glb: export_format='GLB', export_apply=True, export_yup=True, export_gpu_instances=True, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_materials='EXPORT', export_cameras=False, export_lights=False (target under 8 MB).
3. Lite version for low-end phones: hide crowds, half the trees, cars and decorative stalls, and the town houses, export to beach_map_lite.glb in the same folder (target under 3 MB).
4. Camera at 45 degrees from the south-west, render with Eevee 1600 x 1000 to map3d\preview.png; top-down orthographic render to map3d\preview_top.png (that one is the base for the app's 2D view).
5. Print the report: unique and instanced triangle counts, material count, object count, both GLB sizes.
