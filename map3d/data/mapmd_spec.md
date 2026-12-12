## Zones (§4.2)

| id | name | kind | x | y | sort_order |
|---|---|---|---|---|---|
| `main_stage` | Nibiru Arena | `stage` | 517 | 669 | 1 |
| `trap_stage` | Nibiru Central Stage | `stage` | 746 | 393 | 2 |
| `electronic_tent` | The Bus Music Spot | `stage` | 365 | 498 | 3 |
| `food_west` | Food Corner North | `food_court` | 518 | 380 | 4 |
| `food_east` | Food Corner East | `food_court` | 660 | 502 | 5 |
| `hydration_central` | Central Plaza | `hydration` | 471 | 519 | 6 |
| `first_aid_north` | Medical Tent North-West | `first_aid` | 196 | 480 | 7 |
| `main_entrance` | Main Entrance (Acces Rapid North-West) | `entrance` | 200 | 314 | 8 |
| `shuttle_hub` | Bus Station (Statie Autobuz) | `transport` | 23 | 262 | 9 |
| `gate_b` | Gate B · Beach Entrance (Acces Rapid South-East) | `transport` | 780 | 738 | 10 |

## Edges (§4.3)

| id | from_zone_id | to_zone_id | walking_minutes | note | (metres) |
|---|---|---|---|---|---|
| `e01` | `main_entrance` | `shuttle_hub` | 3 | Outside the fence, across the railway crossing | 218 |
| `e02` | `food_west` | `main_entrance` | 4 | Through the north-west gate | 294 |
| `e03` | `first_aid_north` | `main_entrance` | 3 |  | 223 |
| `e04` | `electronic_tent` | `first_aid_north` | 2 |  | 156 |
| `e05` | `electronic_tent` | `food_west` | 4 |  | 260 |
| `e06` | `electronic_tent` | `hydration_central` | 2 |  | 146 |
| `e07` | `electronic_tent` | `main_stage` | 4 | Past the planet lawn | 309 |
| `e08` | `food_west` | `hydration_central` | 2 |  | 164 |
| `e09` | `food_west` | `trap_stage` | 3 | North stall row | 234 |
| `e10` | `food_east` | `food_west` | 4 |  | 252 |
| `e11` | `food_east` | `hydration_central` | 4 |  | 255 |
| `e12` | `hydration_central` | `main_stage` | 2 | Crowd-slowed approach | 172 |
| `e13` | `food_east` | `trap_stage` | 3 |  | 187 |
| `e14` | `food_east` | `main_stage` | 4 |  | 296 |
| `e15` | `gate_b` | `main_stage` | 5 |  | 365 |
| `e16` | `gate_b` | `trap_stage` | 5 | Beach promenade along Strada Emil Costinescu | 366 |

## All-pairs matrix

| from \ to | `main_stage` | `trap_stage` | `electronic_tent` | `food_west` | `food_east` | `main_entrance` | `shuttle_hub` | `first_aid_north` | `hydration_central` | `gate_b` |
|---|---|---|---|---|---|---|---|---|---|---|
| `main_stage` | 0 | 7 | 4 | 4 | 4 | 8 | 11 | 6 | 2 | 5 |
| `trap_stage` | 7 | 0 | 7 | 3 | 3 | 7 | 10 | 9 | 5 | 5 |
| `electronic_tent` | 4 | 7 | 0 | 4 | 6 | 5 | 8 | 2 | 2 | 9 |
| `food_west` | 4 | 3 | 4 | 0 | 4 | 4 | 7 | 6 | 2 | 8 |
| `food_east` | 4 | 3 | 6 | 4 | 0 | 8 | 11 | 8 | 4 | 8 |
| `main_entrance` | 8 | 7 | 5 | 4 | 8 | 0 | 3 | 3 | 6 | 12 |
| `shuttle_hub` | 11 | 10 | 8 | 7 | 11 | 3 | 0 | 6 | 9 | 15 |
| `first_aid_north` | 6 | 9 | 2 | 6 | 8 | 3 | 6 | 0 | 4 | 11 |
| `hydration_central` | 2 | 5 | 2 | 2 | 4 | 6 | 9 | 4 | 0 | 7 |
| `gate_b` | 5 | 5 | 9 | 8 | 8 | 12 | 15 | 11 | 7 | 0 |

## Reference paths

`trap_stage → main_stage` = `trap_stage > food_east > main_stage` (7); `shuttle_hub → main_stage` = `shuttle_hub > main_entrance > food_west > hydration_central > main_stage` (11); `hydration_central → gate_b` = `hydration_central > main_stage > gate_b` (7); `main_entrance → main_stage` = `main_entrance > food_west > hydration_central > main_stage` (8)

## POIs

| id | name | category | zone_id | x | y | source |
|---|---|---|---|---|---|---|
| `water_central` | Water Point Central Plaza | `water` | `hydration_central` | 471 | 519 | no public water-point data; placed at the zone anchor |
| `water_main` | Water Point Nibiru Arena | `water` | `main_stage` | 494 | 640 | no public water-point data; placed beside the Arena |
| `water_trap` | Water Point Central Stage | `water` | `trap_stage` | 722 | 416 | no public water-point data; placed beside the Central Stage |
| `toilets_west` | Toilets North-West | `toilets` | `first_aid_north` | 209 | 405 | official map toilet icon |
| `toilets_north` | Toilets North-East (Central Stage) | `toilets` | `trap_stage` | 664 | 369 | official map toilet icon |
| `toilets_east` | Toilets South-East (Arena / VIP) | `toilets` | `main_stage` | 585 | 647 | official map toilet icon |
| `toilets_gate` | Toilets Main Entrance | `toilets` | `main_entrance` | 209 | 417 | official map shows 3 toilet blocks; this POI shares the north-west block |
| `fa_north_tent` | Medical Tent North-West | `first_aid` | `first_aid_north` | 196 | 479 | official map medical icon |
| `fa_south_post` | Medical Post South-East | `first_aid` | `gate_b` | 737 | 671 | official map medical icon |
| `sec_main_gate` | Police / Security Main Entrance | `security` | `main_entrance` | 277 | 372 | official map MAI icon |
| `sec_main_stage` | Police / Security South-East | `security` | `gate_b` | 745 | 691 | official map MAI icon |
| `stop_shuttles` | Bus Station Bays S1 / S2 | `shuttle_stop` | `shuttle_hub` | 23 | 262 | official map STATIE AUTOBUZ |
| `stop_local_bus` | Local Bus Stop | `shuttle_stop` | `shuttle_hub` | 37 | 279 | beside the bus station |
| `rideshare_gate_b` | Rideshare Pickup Gate B | `rideshare` | `gate_b` | 796 | 746 | street side of the south-east entrance |

## Vendors (ids, names, menus unchanged; only x, y move)

| id | zone_id | x | y | placed on the real position of | nearest zone |
|---|---|---|---|---|---|
| `street_burger_west` | `food_west` | 493 | 363 | Burgr Factory | `food_west` |
| `wrap_roll_west` | `food_west` | 478 | 362 | Nikos Greek Taverna | `food_west` |
| `covrig_co_west` | `food_west` | 522 | 406 | Trenta Pizza | `food_west` |
| `bar_litoral_west` | `food_west` | 520 | 416 | Book Zone | `food_west` |
| `veggie_lab_east` | `food_east` | 671 | 500 | Vafe Obraznice | `food_east` |
| `langos_mare_east` | `food_east` | 663 | 567 | La Balci | `food_east` |
| `mici_grill_east` | `food_east` | 685 | 481 | Meat Inc | `food_east` |
| `pizza_felie_east` | `food_east` | 640 | 439 | Macaroni | `food_east` |
| `bar_val_east` | `food_east` | 692 | 541 | Ursus Beer Station | `food_east` |
| `gelato_tent` | `electronic_tent` | 393 | 403 | American Ice Cream | `electronic_tent` |
| `espresso_poarta` | `main_entrance` | 229 | 412 | official map bar icon | `first_aid_north` |
| `bar_trap` | `trap_stage` | 689 | 399 | official map bar icon | `trap_stage` |

## Decorative layers

In mapmd_spec.json under "decorative" (grid units): venue_outline (replaces the perimeter fence polyline), camping, beach, sea, walkways (real footpaths, replace the straight edge lines), railway. Colours follow the official 2D map: fields #A3FE8E, lawns #98DE93, paths #F7EDE1, sea #A9D4E7, beach #F3E7CC.
