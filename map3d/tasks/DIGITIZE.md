# Task: digitize every marker on the official festival map

> **Done (12 Dec 2026), kept for history.** The result is in `MAP.md` §4 and `map3d/data/mapmd_spec.json` (grid scale 0.84 m per unit). Don't follow these steps again.

You are reading a festival map image and writing down where every marker is, in pixels. Accuracy matters more than speed. Do not write any code that changes other files; your only output is one JSON file.

## Inputs (all in C:\Users\Lus\Desktop\backend bogdan\map3d\reference\)

The official map is a 3840 x 2016 pixel image. It was captured as tiles. Each tile file shows a 1200 x 760 native-pixel window of the map, saved at 800 x 506 (so 1 tile pixel = 1.5 native pixels):

| file | native x of tile left | native y of tile top |
|---|---|---|
| tile_north_west.jpg | 1480 | 0 |
| tile_north_east.jpg | 2560 | 0 |
| tile_mid_west.jpg | 1480 | 620 |
| tile_mid_east.jpg | 2560 | 620 |
| tile_south_west.jpg | 1480 | 1256 |
| tile_south_east.jpg | 2560 | 1256 |

Native pixel = (tile left + tile_x * 1.5, tile top + tile_y * 1.5). Tiles overlap; when a marker appears in two tiles, report it once (average the two positions).

official_full.jpg is the whole map at 800 x 600, with the map image occupying y 91..510 (native = x * 4.8, (y - 91) * 4.8); use it only for things outside the tiles (parking, bus station, heliport, railway station on the far left).

legend_1.jpg and legend_2.jpg are the legend. Marker types:
- Purple circles with a letter: places (A NIBIRU ARENA, B NIBIRU CENTRAL STAGE, C BERARIA NIBIRU by URSUS, D THE FOOL STAND-UP COMEDY, E HYPE PLAY, F PARC DE DISTRACTII, G MUZEUL PLANETELOR, H ROATA PANORAMICA, I NIBIRU SPACE THEATRE, J TIROLIANA LIDL, K INTERNET CAFE ARYO GAMING, L EXPO REPTILE, M SOUNDWAVES TATTOO, N CODITE AFRO, O TEREN DE BASKET by BT, P TERENURI DE PADEL by LIDL, Q ROLLER RINK, R ECLIPSE MUSIC SPOT, S DOMENIILE MITROI, T THE BUS, V PIATA NIBIRU).
- Purple circles with a number: Food Corner stands 1..48 and Cafenea/Bar 49..56 (names in legend_1).
- Pink circles with a number: Fashion Street shops 1..27 (names in legend_1 / legend_2).
- Pink circles with a letter: partners (A URSUS COOLER, B URSUS SPORTS BAR, C URSUS REMIX, D LIDL, E MAGAZIN LIDL, F COCA COLA, G GLO HILO, H BT, J EMAG, K ESSENCE, L SPRITE, M BUMP APP, N TAKIS, O BUMBU, P OPPO, Q VELO, R HEAD & SHOULDERS, S JAGERMEISTER, T STAY FIT, U RED BULL, V KENT, Y PROMOTORS).
- Facility icons (legend "FACILITATI"): bar (glass), toilets (WC people icon), tickets, check-in, locker, medical cross / hospital, medical caravan, sex shop, top-up ($ coin), help desk (i), deposit system, ATM, MAI (police), VIP zone, and the big pink entrance pins ("ACCES RAPID").
- Also note: big stage structures, the ferris wheel, planet sculptures, carousel tent, domes, basketball and padel courts, camping tent rows, parking lot, bus station (STATIE AUTOBUZ), heliport, railway station (GARA COSTINESTI).

## Output

Write C:\Users\Lus\Desktop\backend bogdan\map3d\data\official_points.json: a JSON array, one object per marker:

{"type": "place|food|fashion|partner|facility|structure", "label": "A" or "12" or "toilets", "name": "full name from the legend", "px": native_x, "py": native_y, "seen_in": ["tile_mid_east.jpg"], "confidence": "high|medium|low"}

Rules:
- Report EVERY facility icon separately (every toilet, every bar glass, every $ top-up, every ATM, every medical icon, every entrance pin): those are the most important.
- Use the centre of the circle or icon (for pins, the tip).
- Never guess a marker you cannot read; mark unreadable ones with "label": "?" and "confidence": "low".
- When done, print how many markers of each type you wrote.
