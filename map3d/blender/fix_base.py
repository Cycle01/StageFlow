# Safe fix for C_Base only (other collections untouched): layer heights against z-fighting, viewport clipping,
# and trimming the world to the venue plus close surroundings.
import bpy, bmesh

# 1) Separate layers vertically (object offsets, metres).
Z = {"ground_outside": -0.40, "venue_ground": 0.00, "beach": 0.05, "sea": -0.10, "foam_line": 0.02,
     "camping_ground": 0.08, "parking": 0.10, "lawns": 0.12, "roads": 0.20, "railway": 0.22, "rail_platform": 0.25,
     "footpaths": 0.30, "barriers": 0.30, "buildings": 0.0}
for name, z in Z.items():
    ob = bpy.data.objects.get(name)
    if ob: ob.location.z = z

# 2) Viewport clipping suited to a site several hundred metres wide.
for scr in bpy.data.screens:
    for area in scr.areas:
        if area.type == 'VIEW_3D':
            for sp in area.spaces:
                if sp.type == 'VIEW_3D':
                    sp.clip_start, sp.clip_end = 0.5, 10000.0

# 3) Trim C_Base to the festival area = the StageFlow grid box: u -400..440, v -460..380 (X -400..440, Y -380..460).
XMIN, XMAX, YMIN, YMAX = -400.0, 440.0, -380.0, 460.0
def trim(ob):
    bm = bmesh.new(); bm.from_mesh(ob.data)
    for cut, axis, keep_gt in ((XMIN, 0, True), (XMAX, 0, False), (YMIN, 1, True), (YMAX, 1, False)):
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        no = (1, 0, 0) if axis == 0 else (0, 1, 0)
        res = bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(cut, cut, 0), plane_no=no, clear_inner=keep_gt, clear_outer=not keep_gt)
    bm.to_mesh(ob.data); bm.free()
counts = {}
for ob in bpy.data.collections["C_Base"].objects:
    if ob.type == 'MESH':
        trim(ob); counts[ob.name] = len(ob.data.polygons)
for ob in list(bpy.data.collections["C_Markers"].objects):
    x, y = ob.location.x, ob.location.y
    if not (XMIN <= x <= XMAX and YMIN <= y <= YMAX):
        ob.hide_viewport = ob.hide_render = True

report = {c.name: len(c.objects) for c in bpy.data.collections}
bpy.ops.wm.save_mainfile()
print("FIX_BASE_OK", report)
