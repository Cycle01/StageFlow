# Task: update MAP.md to the real NIBIRU venue layout (map sections only)

> **Done (12 Dec 2026), kept for history.** The result is in `MAP.md` §4 and `map3d/data/mapmd_spec.json` (grid scale 0.84 m per unit). Don't follow these steps again.

Repository: C:\Users\Lus\Desktop\backend bogdan. You edit ONE file: MAP.md. Do not touch code, fixtures or any other file. Do not commit.

The team decided to replace the synthetic venue layout with the real NIBIRU festival venue in Costinești. All new values were computed for you and are in:
- map3d\data\mapmd_spec.md and map3d\data\mapmd_spec.json: zones (names, x, y), the 16 edges with walking minutes, the all-pairs matrix, reference paths, POIs and vendor positions.
Use those numbers exactly. Never invent or recompute coordinates yourself.

## Rules that do not change

- Zone ids, vendor ids, POI ids, menu items, artists, prices, personas and every other id stay exactly as they are (code depends on them). Only names, coordinates, zone assignments, edges, walking minutes, notes and prose about the layout change.
- Grid convention stays: integers 0..1000, origin top-left, y downward, sea to the east (high x). The new grid is 1.2 m per unit, rotated to match the official map; say so in one line in §4.2.
- Vendor names, menus and prices stay synthetic (do not put real businesses' names next to made-up prices). Only their x, y (and zone_id when the spec says so) change.
- Keep the document's style, tables and SQL formatting.

## Every place to update (search the whole file; there are several copies)

1. §4.2 zone anchor table and the `insert into zones` SQL and the `"zones"` array in the §5 bootstrap example: new names and x, y from the spec.
2. §4.2 decorative layers table: replace Sea, Beach strip, Perimeter fence and Walkways rows with the real layout from the spec's "decorative" section (sea and beach polygons, venue outline polyline, walkways drawn from the real footpaths). Keep Route highlight, Zone node, Current-zone beacon and Initial viewport rows.
3. §4.3 edges table, the `insert into zone_edges` SQL and the `"zone_edges"` array in the bootstrap example: the 16 edges from the spec (ids e01..e16, from_zone_id < to_zone_id, minutes and notes). Replace the sentence about "no direct trap_stage–main_stage edge" with the spec's note on that pair.
4. §4.3 all-pairs matrix: replace with the spec matrix, same row and column order.
5. §4.3 path tie-break paragraph: keep the rule text, replace the four reference paths with the spec's reference paths.
6. POIs: the POI table, the `insert into pois` SQL and the `"pois"` array: new x, y and zone_id from the spec.
7. Vendors: `insert into vendors` SQL and every `"vendors"` array (there are several in §5 examples): new x, y (and zone_id if changed) from the spec.
8. festival_meta: venue_label becomes "NIBIRU festival park, Costinești (real venue layout)" everywhere it appears (SQL and bootstrap example). Keep name, dates and disclaimer, and add to the disclaimer: "Venue layout from public map data (© OpenStreetMap contributors, ODbL)."
9. Every example response in §5 that contains walking_minutes, return_walking_minutes, total minutes, path_zone_ids or anything derived from walking time (for example the shortest-path example "shuttle_hub → main_stage", the AI food examples): recompute those numbers from the new matrix and the formulas written in MAP.md (§6.x: time_to_food = walking + projected queue + prep, eat-mode and deadline rules). Keep every other value. If an example becomes impossible or contradictory, fix it minimally and list it in your final report.
10. Any prose that names the old layout (for example "Beach promenade", "main gate chokepoint", "front-of-stage fence", "Gate B lane", the old fence gaps) must match the new layout.

## Finish

Print a short report: every section you changed, every example you recomputed (old → new numbers), and anything you were unsure about. Do not change anything outside MAP.md.
