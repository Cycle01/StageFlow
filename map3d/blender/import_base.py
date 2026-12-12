# Run inside Blender 4.5: builds the exact base of the real NIBIRU venue from map3d/data/nibiru_venue.json.
# Collections: C_Base (OSM geometry, exact), C_Markers (real stand and map-point positions for the modellers).
import bpy, bmesh, json, math, os

ROOT = r"C:\Users\Lus\Desktop\backend bogdan\map3d"
D = json.load(open(os.path.join(ROOT, "data", "nibiru_venue.json"), encoding="utf-8"))

# ---------- reset scene ----------
for ob in list(bpy.data.objects):
    bpy.data.objects.remove(ob, do_unlink=True)
for coll in list(bpy.data.collections):
    bpy.data.collections.remove(coll)
for blk in (bpy.data.meshes, bpy.data.materials, bpy.data.curves, bpy.data.cameras, bpy.data.lights):
    for b in list(blk):
        blk.remove(b)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'

def coll(name):
    c = bpy.data.collections.new(name)
    scene.collection.children.link(c)
    return c

C_BASE, C_MARK = coll("C_Base"), coll("C_Markers")
for n in ("C_World", "C_Venue", "C_Detail", "C_Pins"):
    coll(n)

# ---------- materials ----------
PAL = {
    "M_Outside": "#3B2A78", "M_Lawn": "#4FA83D", "M_LawnDark": "#2F7A2B", "M_Path": "#E3D3A6", "M_Plaza": "#CFC6B0",
    "M_Asphalt": "#3A3A46", "M_Marking": "#F2F2F2", "M_Sand": "#F0E2B6", "M_SeaShallow": "#5FD3E0", "M_SeaDeep": "#2BA6C4",
    "M_Foam": "#FFFFFF", "M_TreeA": "#2E8B3A", "M_TreeB": "#3FA34D", "M_Trunk": "#6B4A2B", "M_StallPink": "#FF4FA3",
    "M_StallMagenta": "#C2187A", "M_StallYellow": "#FFC93C", "M_StallPurple": "#7B3FBF", "M_White": "#F4F4F6",
    "M_Metal": "#8C8C99", "M_Water": "#29B6F6", "M_Red": "#E53935", "M_Teal": "#26C6DA", "M_Rail": "#5A5148",
    "M_Building": "#E9E4DA", "M_Roof": "#B5524A", "M_VenueGround": "#D8CBA4",
}
def hex2rgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c] + [1]
MAT = {}
for name, hx in PAL.items():
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF"); b.inputs["Base Color"].default_value = hex2rgb(hx); b.inputs["Roughness"].default_value = 0.8
    m.diffuse_color = hex2rgb(hx); MAT[name] = m
for name, hx, s in (("M_LED", "#FF4FD8", 3.0), ("M_LEDLime", "#CCFF00", 3.0)):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF"); b.inputs["Base Color"].default_value = hex2rgb(hx)
    b.inputs["Emission Color"].default_value = hex2rgb(hx); b.inputs["Emission Strength"].default_value = s; MAT[name] = m

# ---------- helpers (u right, v down  ->  X = u, Y = -v) ----------
def xy(p): return (p[0], -p[1])

def clean(pts):
    out = []
    for p in pts:
        if not out or abs(out[-1][0] - p[0]) + abs(out[-1][1] - p[1]) > 0.05:
            out.append(p)
    if len(out) > 2 and abs(out[0][0] - out[-1][0]) + abs(out[0][1] - out[-1][1]) < 0.05:
        out.pop()
    return out

def merged(name, mat, collection):
    me = bpy.data.meshes.new(name); ob = bpy.data.objects.new(name, me); collection.objects.link(ob)
    me.materials.append(MAT[mat]); return ob, bmesh.new()

def finish(ob, bm):
    bm.normal_update(); bm.to_mesh(ob.data); bm.free()

def add_poly(bm, pts, z, height=0.0):
    pts = clean(pts)
    if len(pts) < 3: return
    area = sum(pts[i][0] * -pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * -pts[i][1] for i in range(len(pts)))
    if area < 0: pts = pts[::-1]
    bot = [bm.verts.new((*xy(p), z)) for p in pts]
    if height <= 0:
        try: bm.faces.new(bot)
        except ValueError: pass
        return
    top = [bm.verts.new((*xy(p), z + height)) for p in pts]
    try: bm.faces.new(top)
    except ValueError: pass
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        try: bm.faces.new((bot[i], bot[j], top[j], top[i]))
        except ValueError: pass

def add_ribbon(bm, pts, width, z):
    pts = clean(pts)
    if len(pts) < 2: return
    P = [xy(p) for p in pts]; L, R = [], []
    for i, (x, y) in enumerate(P):
        a = P[max(i - 1, 0)]; b = P[min(i + 1, len(P) - 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]; ln = math.hypot(dx, dy) or 1
        nx, ny = -dy / ln * width / 2, dx / ln * width / 2
        L.append(bm.verts.new((x + nx, y + ny, z))); R.append(bm.verts.new((x - nx, y - ny, z)))
    for i in range(len(P) - 1):
        try: bm.faces.new((L[i], R[i], R[i + 1], L[i + 1]))
        except ValueError: pass

O = D["osm"]

# Ground outside the venue (violet), covering the whole world area.
ob, bm = merged("ground_outside", "M_Outside", C_BASE)
add_poly(bm, [(-700, -700), (900, -700), (900, 1300), (-700, 1300)], -0.05); finish(ob, bm)

# Venue ground.
ob, bm = merged("venue_ground", "M_VenueGround", C_BASE)
for f in O["venue_outline"]: add_poly(bm, f["pts"], 0.0)
finish(ob, bm)

# Beach.
ob, bm = merged("beach", "M_Sand", C_BASE)
for f in O["beach"]: add_poly(bm, f["pts"], 0.01)
finish(ob, bm)

# Sea: everything east of the coastline inside the world box.
coast = sorted([p for f in O["coastline"] for p in f["pts"] if -700 <= p[1] <= 1300], key=lambda p: p[1])
if coast:
    sea = coast + [(900, coast[-1][1]), (900, coast[0][1])]
    ob, bm = merged("sea", "M_SeaShallow", C_BASE); add_poly(bm, sea, 0.02); finish(ob, bm)
    ob, bm = merged("foam_line", "M_Foam", C_BASE); add_ribbon(bm, coast, 2.0, 0.04); finish(ob, bm)

# Camping area.
ob, bm = merged("camping_ground", "M_LawnDark", C_BASE)
for f in O["camping"]: add_poly(bm, f["pts"], 0.02)
finish(ob, bm)

# Lawns.
ob, bm = merged("lawns", "M_Lawn", C_BASE)
for f in O["lawns"]: add_poly(bm, f["pts"], 0.03, 0.05)
finish(ob, bm)

# Parking.
ob, bm = merged("parking", "M_Asphalt", C_BASE)
for f in O["parking"]: add_poly(bm, f["pts"], 0.02)
finish(ob, bm)

# Roads by class.
W = {"tertiary": 8.0, "residential": 6.5, "unclassified": 6.0, "service": 4.0, "track": 3.0}
ob, bm = merged("roads", "M_Asphalt", C_BASE)
for f in O["roads"]: add_ribbon(bm, f["pts"], W.get(f["kind"], 5.0), 0.04)
finish(ob, bm)

# Festival footpaths.
ob, bm = merged("footpaths", "M_Path", C_BASE)
for f in O["footpaths"]: add_ribbon(bm, f["pts"], 4.0 if f["kind"] == "pedestrian" else 2.5, 0.06)
finish(ob, bm)

# Railway and platform.
ob, bm = merged("railway", "M_Rail", C_BASE)
for f in O["railway"]: add_ribbon(bm, f["pts"], 3.0, 0.05)
finish(ob, bm)
ob, bm = merged("rail_platform", "M_Plaza", C_BASE)
for f in O["rail_platform"]: add_ribbon(bm, f["pts"], 4.0, 0.0);
finish(ob, bm)

# Fences / barriers.
ob, bm = merged("barriers", "M_Metal", C_BASE)
for f in O["barriers"]:
    pts = clean(f["pts"])
    for i in range(len(pts) - 1):
        add_poly(bm, [pts[i], pts[i + 1], (pts[i + 1][0] + 0.1, pts[i + 1][1] + 0.1), (pts[i][0] + 0.1, pts[i][1] + 0.1)], 0.0, 1.8)
finish(ob, bm)

# Buildings: walls and roofs, height from levels (3 m each) or 6 m.
ob, bm = merged("buildings", "M_Building", C_BASE)
for f in O["buildings"]:
    h = (f["levels"] or 2) * 3.0
    add_poly(bm, f["pts"], 0.0, h)
finish(ob, bm)

# ---------- markers ----------
CAT_MAT = {"food": "M_StallPink", "coffee": "M_StallYellow", "nightlife": "M_StallMagenta", "shopping": "M_StallPurple",
           "beauty": "M_StallPurple", "entertainment": "M_LED", "activities": "M_Teal", "health": "M_Red", "financial": "M_White"}
def marker(name, u, v, mat, size=2.0, height=2.5):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); ob.location = (u, -v, height / 2); ob.scale = (size, size, height)
    me.materials.append(MAT[mat]); C_MARK.objects.link(ob)
    return ob

def slug(s):
    return "".join(ch.lower() if ch.isalnum() else "_" for ch in s).strip("_")

for st in D["stands"]:
    ob = marker("stand_" + slug(st["name"]), st["u"], st["v"], CAT_MAT.get(st["category"], "M_White"))
    ob["category"], ob["source"], ob["lat"], ob["lng"] = st["category"], st["source"], st["lat"], st["lng"]
for p in D["image_points"]:
    ob = marker("point_" + p["id"], p["u"], p["v"], "M_Teal", 1.5, 6.0)
    ob["kind"], ob["source"], ob["accuracy_m"] = p["kind"], p["source"], p["accuracy_m"]

# Sun for previews.
sun = bpy.data.lights.new("Sun", 'SUN'); sun.energy = 3.0
so = bpy.data.objects.new("Sun", sun); so.rotation_euler = (math.radians(50), 0, math.radians(30)); scene.collection.objects.link(so)
scene.world = scene.world or bpy.data.worlds.new("World")

tri = 0
for ob in bpy.data.objects:
    if ob.type == 'MESH':
        tri += sum(len(p.vertices) - 2 for p in ob.data.polygons)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "beach_map.blend"))
print("IMPORT_BASE_OK objects=%d triangles~%d" % (len(bpy.data.objects), tri))
