# Renders preview_top.png (orthographic, grid-aligned) and preview.png (45 degree view) into map3d/.
import bpy, math, os
ROOT = r"C:\Users\Lus\Desktop\backend bogdan\map3d"
sc = bpy.context.scene
sc.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE'
sc.view_settings.view_transform = 'Standard'
sc.world.use_nodes = True
bg = sc.world.node_tree.nodes.get("Background")
if bg: bg.inputs[1].default_value = 0.35
sun = bpy.data.objects.get("Sun")
if sun: sun.data.energy = 2.2

def cam(name, loc, rot, ortho=None, lens=35):
    c = bpy.data.objects.get(name)
    if not c:
        c = bpy.data.objects.new(name, bpy.data.cameras.new(name)); sc.collection.objects.link(c)
    c.location, c.rotation_euler = loc, rot
    c.data.clip_end = 5000
    if ortho: c.data.type, c.data.ortho_scale = 'ORTHO', ortho
    else: c.data.type, c.data.lens = 'PERSP', lens
    return c

# Grid box: u -400..440, v -460..380  ->  centre in Blender XY = (20, 40)
top = cam("CamTop", (20, 40, 700), (0, 0, 0), ortho=840)
sc.camera = top; sc.render.resolution_x = sc.render.resolution_y = 1400
sc.render.filepath = os.path.join(ROOT, "preview_top.png"); bpy.ops.render.render(write_still=True)

persp = cam("CamPersp", (-300, -420, 380), (math.radians(55), 0, math.radians(-38)), lens=32)
sc.camera = persp; sc.render.resolution_x, sc.render.resolution_y = 1600, 1000
sc.render.filepath = os.path.join(ROOT, "preview.png"); bpy.ops.render.render(write_still=True)
print("PREVIEW_OK")
